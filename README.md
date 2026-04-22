# Coastal Clean Quote Form System

This site is a static Cloudflare Pages website with a secure quote form backend in Cloudflare Pages Functions.

When a customer submits the quote form:

1. Images are validated and uploaded to Cloudflare R2.
2. Public image links are included in the lead notification.
3. Twilio sends one SMS lead notification to the business number.
4. Twilio sends one SMS confirmation to the customer.
5. The form shows a clean success or error state.

No Twilio secrets are exposed in browser JavaScript.

## Project Structure

```text
index.html
styles.css
script.js
pics/
functions/
  api/
    quote.js
```

Cloudflare Pages automatically serves `functions/api/quote.js` at:

```text
/api/quote
```

## Required Cloudflare Setup

### 1. Create an R2 Bucket

Create an R2 bucket for quote form uploads. Example bucket name:

```text
coastal-clean-quote-uploads
```

The uploaded images need public links. In Cloudflare R2, enable public access by using either:

- an R2 public `r2.dev` URL, or
- a custom domain connected to the bucket.

Copy the public base URL. It should look similar to one of these:

```text
https://pub-yourbucketid.r2.dev
https://uploads.yourdomain.com
```

Do not include a trailing slash.

### 2. Bind the R2 Bucket to Pages Functions

In Cloudflare:

1. Go to **Workers & Pages**.
2. Open the Pages project for this website.
3. Go to **Settings**.
4. Go to **Functions**.
5. Add an **R2 bucket binding**.
6. Set the binding variable name to:

```text
QUOTE_UPLOAD_BUCKET
```

7. Select the R2 bucket you created.

The code expects the binding name to be exactly `QUOTE_UPLOAD_BUCKET`.

## Environment Variables

Set these in your Cloudflare Pages project:

1. Go to **Workers & Pages**.
2. Open the Pages project.
3. Go to **Settings**.
4. Go to **Environment variables**.
5. Add the variables below for Production. Add them for Preview too if you test preview deployments.

### Required Twilio Variables

```text
TWILIO_ACCOUNT_SID
TWILIO_AUTH_TOKEN
TWILIO_FROM_NUMBER
BUSINESS_ALERT_NUMBER
BUSINESS_NAME
```

Use E.164 phone format for phone numbers:

```text
+15551234567
```

Default business name if left blank in code:

```text
Coastal Clean Pressure Wash
```

### Optional Twilio Variable

```text
TWILIO_MESSAGING_SERVICE_SID
```

If `TWILIO_MESSAGING_SERVICE_SID` is set, the function sends through that Messaging Service.

If it is not set, the function sends through `TWILIO_FROM_NUMBER`.

### Required Upload URL Variable

```text
R2_PUBLIC_BASE_URL
```

Example:

```text
https://uploads.yourdomain.com
```

or:

```text
https://pub-yourbucketid.r2.dev
```

This is used to turn stored R2 object keys into public image links for the SMS notification.

## Twilio Notes

- `TWILIO_AUTH_TOKEN` must be stored only as a Cloudflare environment variable.
- Do not put Twilio credentials in `script.js`, `index.html`, or any public file.
- If you use a Twilio trial account, Twilio may require recipient numbers to be verified.
- The business notification goes to `BUSINESS_ALERT_NUMBER`.
- The customer confirmation goes to the customer phone number from the form.

## SMS Behavior

The business alert SMS includes:

```text
New quote request for {{BUSINESS_NAME}}

Name: {fullName}
Phone: {phone}
Email: {email}
Address: {propertyAddress}
Service: {serviceNeeded}
Notes: {notes}

Photos:
{publicImageLink1}
{publicImageLink2}
```

The customer confirmation SMS says:

```text
Thank you for contacting Coastal Clean Pressure Wash. We received your quote request and a team member will reach out immediately.
```

## Validation and Spam Protection

Frontend validation:

- required name, phone, email, address, service, and photos
- 1 to 5 images
- image file types only
- 5 MB maximum per image
- loading, success, and error states

Backend validation:

- honeypot field
- basic IP rate limiting
- required field checks
- service allowlist
- phone normalization
- email validation
- text sanitization
- 1 to 5 image uploads
- image type validation
- 5 MB maximum per image
- Twilio runs only from the server function

## Deploy to Cloudflare Pages

### Option A: Connect a Git Repository

1. Create a GitHub repository.
2. Push this project to the repository.
3. In Cloudflare, go to **Workers & Pages**.
4. Choose **Create application**.
5. Choose **Pages**.
6. Connect the GitHub repository.
7. Use these build settings:

```text
Framework preset: None
Build command: leave blank
Build output directory: /
```

8. Add the environment variables.
9. Add the R2 bucket binding.
10. Deploy.

### Option B: Deploy From the Command Line

Install Wrangler if needed:

```bash
npm install -g wrangler
```

Log in:

```bash
wrangler login
```

Deploy:

```bash
wrangler pages deploy . --project-name coastal-clean
```

You still need to add the environment variables and R2 bucket binding in Cloudflare.

## Local Testing

For full local testing of Pages Functions and R2 bindings, use Wrangler:

```bash
npx wrangler pages dev .
```

For a quick static preview only, you can open `index.html` in your browser, but the quote form endpoint will only work when served through Cloudflare Pages or Wrangler Pages dev with the correct bindings.

## Files to Edit Later

- Form fields and page copy: `index.html`
- Form styling and success/error states: `styles.css`
- Client validation and submission behavior: `script.js`
- Backend validation, upload handling, and Twilio SMS: `functions/api/quote.js`
