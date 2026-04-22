const allowedServices = new Set([
  "Driveway Cleaning",
  "Sidewalk / Walkway Cleaning",
  "Front Entry Path Cleaning",
  "Small Concrete Patio Cleaning",
  "Pool Deck Cleaning",
  "Porch / Stoop / Front Pad Cleaning",
  "Curb Cleaning",
  "Trash Can Pad / Side Slab Cleaning",
  "Multiple Areas",
]);

const allowedImageTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

const rateLimitStore = new Map();
const maxImages = 5;
const maxImageSize = 5 * 1024 * 1024;
const rateLimitWindowMs = 60 * 60 * 1000;
const rateLimitMax = 5;

function handleOptions() {
  return jsonResponse({ success: true });
}

async function handlePost({ request, env }) {
  try {
    const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
    const rateLimited = isRateLimited(clientIp);

    if (rateLimited) {
      return jsonResponse(
        { success: false, error: "Too many quote requests. Please try again later." },
        429
      );
    }

    validateEnvironment(env);

    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return jsonResponse({ success: false, error: "Invalid form submission." }, 400);
    }

    const formData = await request.formData();

    if (sanitizeText(formData.get("website"), 100)) {
      return jsonResponse({ success: true });
    }

    const lead = {
      fullName: sanitizeText(formData.get("fullName"), 120),
      email: sanitizeText(formData.get("email"), 160),
      phone: normalizePhone(formData.get("phone")),
      propertyAddress: sanitizeText(formData.get("propertyAddress"), 220),
      serviceNeeded: sanitizeText(formData.get("serviceNeeded"), 120),
      notes: sanitizeText(formData.get("notes"), 900),
    };

    const validationError = validateLead(lead);
    if (validationError) {
      return jsonResponse({ success: false, error: validationError }, 400);
    }

    const photos = formData.getAll("photos").filter(isFileWithName);
    const photoError = validatePhotos(photos);
    if (photoError) {
      return jsonResponse({ success: false, error: photoError }, 400);
    }

    const photoLinks = await uploadPhotos(photos, env);
    const businessName = sanitizeText(env.BUSINESS_NAME, 120) || "Coastal Clean Pressure Wash";
    const businessMessage = buildBusinessMessage(lead, photoLinks, businessName);
    const customerMessage =
      "Thank you for contacting Coastal Clean Pressure Wash. We received your quote request and a team member will reach out immediately.";

    await sendTwilioMessage(env, normalizePhone(env.BUSINESS_ALERT_NUMBER), businessMessage);
    await sendTwilioMessage(env, lead.phone, customerMessage);

    return jsonResponse({ success: true, message: "Quote request received." });
  } catch (error) {
    console.error("Quote form error:", {
      message: error.message,
      stack: error.stack,
    });

    return jsonResponse(
      { success: false, error: "Unable to submit your request right now. Please try again." },
      500
    );
  }
}

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return handleOptions();
  if (context.request.method === "POST") return handlePost(context);

  return jsonResponse({ success: false, error: "Method not allowed." }, 405);
}

function validateEnvironment(env) {
  const required = [
    "TWILIO_ACCOUNT_SID",
    "TWILIO_AUTH_TOKEN",
    "BUSINESS_ALERT_NUMBER",
    "R2_PUBLIC_BASE_URL",
  ];

  const missing = required.filter((key) => !env[key]);
  if (!env.TWILIO_MESSAGING_SERVICE_SID && !env.TWILIO_FROM_NUMBER) {
    missing.push("TWILIO_FROM_NUMBER or TWILIO_MESSAGING_SERVICE_SID");
  }

  if (!env.QUOTE_UPLOAD_BUCKET) {
    missing.push("QUOTE_UPLOAD_BUCKET R2 binding");
  }

  if (missing.length > 0) {
    throw new Error(`Missing required configuration: ${missing.join(", ")}`);
  }

  if (!normalizePhone(env.BUSINESS_ALERT_NUMBER)) {
    throw new Error("BUSINESS_ALERT_NUMBER must be a valid E.164 or US phone number.");
  }

  if (!env.TWILIO_MESSAGING_SERVICE_SID && !normalizePhone(env.TWILIO_FROM_NUMBER)) {
    throw new Error("TWILIO_FROM_NUMBER must be a valid E.164 or US phone number.");
  }
}

function validateLead(lead) {
  if (!lead.fullName) return "Please enter your full name.";
  if (!lead.phone) return "Please enter a valid phone number.";
  if (!isValidEmail(lead.email)) return "Please enter a valid email address.";
  if (!lead.propertyAddress) return "Please enter the property address.";
  if (!allowedServices.has(lead.serviceNeeded)) return "Please select a valid service.";
  return "";
}

function validatePhotos(photos) {
  if (photos.length < 1) return "Please upload at least 1 photo.";
  if (photos.length > maxImages) return "Please upload no more than 5 photos.";

  for (const photo of photos) {
    if (!allowedImageTypes.has(photo.type)) {
      return "Photos must be JPG, PNG, WEBP, GIF, HEIC, or HEIF image files.";
    }

    if (photo.size > maxImageSize) {
      return "Each photo must be 5 MB or smaller.";
    }
  }

  return "";
}

async function uploadPhotos(photos, env) {
  const baseUrl = env.R2_PUBLIC_BASE_URL.replace(/\/+$/, "");
  const datePart = new Date().toISOString().slice(0, 10);

  return Promise.all(
    photos.map(async (photo, index) => {
      const extension = getExtension(photo);
      const key = `quote-uploads/${datePart}/${Date.now()}-${index + 1}-${crypto.randomUUID()}${extension}`;

      await env.QUOTE_UPLOAD_BUCKET.put(key, await photo.arrayBuffer(), {
        httpMetadata: {
          contentType: photo.type,
        },
        customMetadata: {
          originalName: sanitizeFilename(photo.name),
        },
      });

      return `${baseUrl}/${key}`;
    })
  );
}

async function sendTwilioMessage(env, to, body) {
  const params = new URLSearchParams({
    To: to,
    Body: body,
  });

  if (env.TWILIO_MESSAGING_SERVICE_SID) {
    params.set("MessagingServiceSid", env.TWILIO_MESSAGING_SERVICE_SID);
  } else {
    params.set("From", normalizePhone(env.TWILIO_FROM_NUMBER));
  }

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    console.error("Twilio API error:", {
      status: response.status,
      body: errorBody,
    });
    throw new Error("Twilio message failed.");
  }
}

function buildBusinessMessage(lead, photoLinks, businessName) {
  const fields = {
    Name: lead.fullName,
    Phone: lead.phone,
    Email: lead.email,
    Address: lead.propertyAddress,
    Service: lead.serviceNeeded,
    Notes: lead.notes || "N/A",
  };

  let message = [
    `New quote request for ${businessName}`,
    "",
    ...Object.entries(fields).map(([label, value]) => `${label}: ${value || "N/A"}`),
    "",
    "Photos:",
    ...photoLinks,
  ].join("\n");

  if (message.length <= 1500) return message;

  message = [
    `New quote request for ${businessName}`,
    `Name: ${fields.Name}`,
    `Phone: ${fields.Phone}`,
    `Email: ${fields.Email}`,
    `Address: ${fields.Address}`,
    `Service: ${fields.Service}`,
    `Notes: ${truncate(fields.Notes, 240)}`,
    "Photos:",
    ...photoLinks,
  ].join("\n");

  if (message.length <= 1500) return message;

  return [
    `New quote request for ${businessName}`,
    `N: ${fields.Name}`,
    `P: ${fields.Phone}`,
    `E: ${fields.Email}`,
    `A: ${truncate(fields.Address, 140)}`,
    `S: ${fields.Service}`,
    `Notes: ${truncate(fields.Notes, 120)}`,
    "Photos:",
    ...photoLinks,
  ].join("\n");
}

function isRateLimited(clientIp) {
  const now = Date.now();
  const current = rateLimitStore.get(clientIp) || { count: 0, resetAt: now + rateLimitWindowMs };

  if (current.resetAt <= now) {
    rateLimitStore.set(clientIp, { count: 1, resetAt: now + rateLimitWindowMs });
    return false;
  }

  current.count += 1;
  rateLimitStore.set(clientIp, current);
  return current.count > rateLimitMax;
}

function normalizePhone(value) {
  const raw = String(value || "").trim();
  const plusDigits = raw.replace(/[^\d+]/g, "");

  if (/^\+[1-9]\d{7,14}$/.test(plusDigits)) {
    return plusDigits;
  }

  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;

  return "";
}

function sanitizeText(value, maxLength) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function sanitizeFilename(value) {
  return String(value || "photo")
    .replace(/[^a-z0-9._-]/gi, "-")
    .replace(/-+/g, "-")
    .slice(0, 120);
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || "");
}

function isFileWithName(value) {
  return value && typeof value === "object" && typeof value.arrayBuffer === "function" && value.name;
}

function getExtension(file) {
  const typeMap = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/heic": ".heic",
    "image/heif": ".heif",
  };

  return typeMap[file.type] || "";
}

function truncate(value, maxLength) {
  const text = String(value || "N/A");
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 3)}...`;
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
