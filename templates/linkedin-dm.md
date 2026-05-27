---
variant: linkedin-dm
description: LinkedIn DM variant. 300-char hard cap. No signature. Hook + relevance + question.
---

# LinkedIn DM

Used by `/draft-linkedin`. LinkedIn DMs read on mobile, in a notification preview, by someone who didn't ask to be messaged. The bar is brutal.

## Hard caps

- **300 characters total.** Including spaces and punctuation. Count before saving.
- **No subject** (LinkedIn DMs don't have one).
- **No signature** (your profile is the signature).
- **One question max.**

## Structure

```
Hi {{first_name}} — {{hook_one_line}}. {{relevance_one_line}}. {{question}}?
```

Three sentences. The em-dash after the greeting is intentional — it lets the first 80 chars (the notification preview) land the hook.

## Worked example

```
Hi Sarah — saw the Acme careers page is still on Pages Router with 2 FE roles open. I migrate Next.js apps to App Router as a 2-3 week fractional thing, fits exactly that gap. Worth a quick async?
```

Character count: 195. ✅

## Hard rules

- **First 80 characters MUST contain the hook.** That's the mobile notification preview — if the hook isn't there, the DM is invisible.
- **No "Hope you're well" / "Hope this finds you well".** Wastes the preview, screams template.
- **No links.** LinkedIn flags messages with links and they get caught in the spam tab. Drop the calendly.
- **No "I'd love to" / "I wanted to reach out".** Cut the preamble; start with the hook.
- **One question, ends with `?`.** "Worth a quick chat?", "Open to a 2-min Loom?", "Mind if I send a quick note about it?".

## Companion output

Along with the DM text, `/draft-linkedin` should generate the LinkedIn search URL so the user can find the decision maker manually:

```
https://www.linkedin.com/search/results/people/?keywords={{first_name}}%20{{last_name}}%20{{company}}
```

**Never** scrape LinkedIn. The URL is for the user to open in a browser.
