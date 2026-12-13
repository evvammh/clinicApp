# Switching on automatic WhatsApp reminders

Sahaj sends a reminder the evening before each booked appointment (18:00 India time), using
Meta's WhatsApp Cloud API. Until the steps below are done, reminders still work by hand: the
Today screen lists tomorrow's appointments with a one-tap **Send** button.

One WhatsApp Business number can serve every clinic on Sahaj; the clinic's name goes inside
each message.

## 1. Get a WhatsApp Business number (once)

1. Create a Meta Business account at business.facebook.com, if you do not have one.
2. At developers.facebook.com, create an app of type **Business** and add the **WhatsApp** product.
3. Add a phone number for sending. It must not already be in use on the normal WhatsApp or
   WhatsApp Business phone app. Verify it by SMS or call.
4. Complete business verification in Meta Business Settings when asked (needed to send to
   more than a small test list).

## 2. Create the message template

In WhatsApp Manager → Message templates → Create template:

- **Name:** `appointment_reminder`
- **Category:** Utility
- **Languages:** add both **Hindi (hi)** and **English (en)**
- **Body** (4 variables, in this order: first name, clinic name, date, time)

English:
> Hello {{1}}, a reminder of your physiotherapy session at {{2}} tomorrow, {{3}}, at {{4}}. Please let us know if you can't make it.

Hindi:
> नमस्ते {{1}}, {{2}} में कल ({{3}}) {{4}} बजे आपका फ़िज़ियोथेरेपी सेशन है। अगर न आ पाएँ तो कृपया बता दें।

Wait until both show **Approved**.

## 3. Get the two values Sahaj needs

- **Phone number ID**: WhatsApp → API Setup, under the sending number.
- **Access token**: create a System User in Business Settings → Users → System users, give it
  the app and the WhatsApp account, and generate a token with `whatsapp_business_messaging`.
  Use this permanent token, not the 24-hour test token.

## 4. Add them to the Worker

Cloudflare dashboard → Workers & Pages → **clinicapp** → Settings → Variables and Secrets → Add:

| Name | Type | Value |
| --- | --- | --- |
| `WA_TOKEN` | Secret | the access token |
| `WA_PHONE_ID` | Text | the phone number ID |
| `WA_TEMPLATE` | Text (optional) | only if the template is not named `appointment_reminder` |
| `WA_API_VERSION` | Text (optional) | Graph API version; default `v26.0` |

Deploy (or let the next GitHub push deploy).

## 5. Switch it on per clinic

The clinic owner opens **Settings → WhatsApp reminders**, switches it on and picks Hindi or
English. The card shows **Connected**, how many are due tomorrow, and a **Send tomorrow's now**
button for testing.

## Notes

- Only appointments with status *booked* and a valid Indian mobile number get a reminder.
  Sample patients never do. Each appointment is reminded at most once.
- Meta charges per template message; check the current India rate for Utility messages on
  Meta's WhatsApp pricing page.
- Patients must have agreed to receive WhatsApp messages from the clinic (the consent tick at
  registration covers the clinic keeping their records; mention reminders when you ask).
