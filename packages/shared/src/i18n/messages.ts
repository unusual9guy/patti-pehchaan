import type { Food, Language, Slot } from "../types.js";

/**
 * All user-facing WhatsApp copy, trilingual from day one.
 *
 * review:
 *  - "pending"     medicine / dose / safety wording. MUST be signed off by the pharmacist or doctor
 *                  reviewer in all three languages before launch. Production refuses to boot while any
 *                  entry is pending unless ALLOW_UNREVIEWED_COPY=true (see apps/api/src/config.ts).
 *  - "reviewed"    signed off (record reviewer + date in docs/copy-review.md).
 *  - "not_medical" UI/plumbing copy; no clinical review needed.
 *
 * Placeholders: {name}. Every placeholder used in one language must exist in all three (tested).
 */
export type ReviewState = "pending" | "reviewed" | "not_medical";
export interface Entry {
  review: ReviewState;
  en: string;
  hi: string;
  bn: string;
}

export const MESSAGES = {
  lang_prompt: {
    review: "not_medical",
    en: "Welcome to Patti Pehchaan.\nChoose your language. / अपनी भाषा चुनें। / আপনার ভাষা বেছে নিন।",
    hi: "Patti Pehchaan में आपका स्वागत है।\nअपनी भाषा चुनें। / Choose your language. / আপনার ভাষা বেছে নিন।",
    bn: "Patti Pehchaan-এ স্বাগত।\nআপনার ভাষা বেছে নিন। / Choose your language. / अपनी भाषा चुनें।",
  },
  welcome: {
    review: "not_medical",
    en: "You're all set. Send a clear photo of a full medicine strip or its box, front side first.",
    hi: "आप तैयार हैं। दवा की पूरी पत्ती या उसके डिब्बे की साफ़ फ़ोटो भेजें, पहले सामने वाला हिस्सा।",
    bn: "সব তৈরি। ওষুধের পুরো পাতা বা বাক্সের পরিষ্কার ছবি পাঠান, আগে সামনের দিক।",
  },
  reading: {
    review: "not_medical",
    en: "Reading the strip…",
    hi: "पत्ती पढ़ रहे हैं…",
    bn: "পাতাটা পড়ছি…",
  },
  retake_blurry: {
    review: "not_medical",
    en: "The photo is blurry. Hold the phone steady and send it again.",
    hi: "फ़ोटो धुंधली है। फ़ोन स्थिर रखकर फिर से भेजें।",
    bn: "ছবিটা ঝাপসা। ফোন স্থির রেখে আবার পাঠান।",
  },
  retake_glare: {
    review: "not_medical",
    en: "There's too much shine on the foil. Tilt the strip away from the light and send it again.",
    hi: "पन्नी पर चमक ज़्यादा है। पत्ती को रोशनी से थोड़ा तिरछा करके फिर भेजें।",
    bn: "ফয়েলে আলো বেশি চকচক করছে। পাতাটা আলো থেকে একটু ঘুরিয়ে আবার পাঠান।",
  },
  retake_cropped: {
    review: "not_medical",
    en: "Part of the strip is cut off in the photo. Fit the whole strip in the frame and send it again.",
    hi: "फ़ोटो में पत्ती का कुछ हिस्सा कट गया है। पूरी पत्ती फ़्रेम में रखकर फिर भेजें।",
    bn: "ছবিতে পাতার কিছু অংশ বাদ পড়েছে। পুরো পাতা ফ্রেমে রেখে আবার পাঠান।",
  },
  retake_not_medicine: {
    review: "not_medical",
    en: "This doesn't look like a medicine strip or box. Send a photo of the strip.",
    hi: "यह दवा की पत्ती या डिब्बा नहीं लगता। पत्ती की फ़ोटो भेजें।",
    bn: "এটা ওষুধের পাতা বা বাক্স মনে হচ্ছে না। পাতার ছবি পাঠান।",
  },
  retake_cut_piece: {
    review: "pending",
    en: "This piece is already cut and the name or expiry is missing. Send the box or a full strip, or ask your chemist.",
    hi: "यह टुकड़ा पहले से कटा है और नाम या एक्सपायरी नहीं दिख रही। डिब्बा या पूरी पत्ती भेजें, या अपने केमिस्ट से पूछें।",
    bn: "এই টুকরোটা আগেই কাটা, নাম বা মেয়াদ দেখা যাচ্ছে না। বাক্স বা পুরো পাতা পাঠান, অথবা আপনার কেমিস্টকে জিজ্ঞেস করুন।",
  },
  retake_unreadable: {
    review: "not_medical",
    en: "I couldn't read the name and expiry. Send a closer photo in good light, or a photo of the back for batch and expiry.",
    hi: "नाम और एक्सपायरी पढ़ नहीं पाए। अच्छी रोशनी में पास से फ़ोटो भेजें, या बैच और एक्सपायरी के लिए पीछे की फ़ोटो।",
    bn: "নাম আর মেয়াদ পড়তে পারিনি। ভালো আলোয় কাছ থেকে ছবি পাঠান, বা ব্যাচ ও মেয়াদের জন্য পেছনের ছবি।",
  },
  confirm_summary: {
    review: "pending",
    en: "{name}\nBatch {batch} · Expires {expiry}\nIs this right?",
    hi: "{name}\nबैच {batch} · एक्सपायरी {expiry}\nक्या यह सही है?",
    bn: "{name}\nব্যাচ {batch} · মেয়াদ {expiry}\nএটা কি ঠিক?",
  },
  fix_prompt: {
    review: "not_medical",
    en: "Reply with the right value, like:\nexpiry 08/2027\nbatch AB1234\nname Telma 40",
    hi: "सही जानकारी लिखकर भेजें, जैसे:\nexpiry 08/2027\nbatch AB1234\nname Telma 40",
    bn: "ঠিক তথ্যটা লিখে পাঠান, যেমন:\nexpiry 08/2027\nbatch AB1234\nname Telma 40",
  },
  fix_unknown: {
    review: "not_medical",
    en: "I didn't get that. Start with name, batch or expiry, like: expiry 08/2027",
    hi: "समझ नहीं आया। name, batch या expiry से शुरू करें, जैसे: expiry 08/2027",
    bn: "বুঝতে পারিনি। name, batch বা expiry দিয়ে শুরু করুন, যেমন: expiry 08/2027",
  },
  ask_slots: {
    review: "pending",
    en: "Saved {name}. When should it be taken?",
    hi: "{name} सेव हो गई। इसे कब लेना है?",
    bn: "{name} সেভ হয়েছে। এটা কখন খেতে হবে?",
  },
  ask_food: {
    review: "pending",
    en: "Before or after food?",
    hi: "खाने से पहले या बाद में?",
    bn: "খাওয়ার আগে না পরে?",
  },
  schedule_saved: {
    review: "pending",
    en: "Done. I'll remind {patient}: {slots}, {food}.\nPatti Pehchaan repeats what you entered. It does not decide doses.",
    hi: "हो गया। मैं {patient} को याद दिलाऊँगा: {slots}, {food}।\nPatti Pehchaan वही दोहराता है जो आपने लिखा। यह खुराक तय नहीं करता।",
    bn: "হয়ে গেছে। আমি {patient}-কে মনে করাব: {slots}, {food}।\nPatti Pehchaan আপনি যা লিখেছেন তাই বলে। এটা ডোজ ঠিক করে না।",
  },
  labels_queued: {
    review: "pending",
    en: "Making your labels. The PDF will arrive here shortly; print it on A4 and stick one on each box.",
    hi: "आपके लेबल बन रहे हैं। PDF जल्दी यहीं आएगा; A4 पर प्रिंट करें और हर डिब्बे पर एक चिपकाएँ।",
    bn: "আপনার লেবেল তৈরি হচ্ছে। PDF একটু পরেই এখানে আসবে; A4-এ প্রিন্ট করে প্রতিটি বাক্সে একটা লাগান।",
  },
  labels_none: {
    review: "pending",
    en: "No saved medicines to label yet. Send a strip photo first.",
    hi: "लेबल के लिए अभी कोई सेव दवाई नहीं है। पहले पत्ती की फ़ोटो भेजें।",
    bn: "লেবেলের জন্য এখনো কোনো সেভ করা ওষুধ নেই। আগে পাতার ছবি পাঠান।",
  },
  schedule_skipped: {
    review: "not_medical",
    en: "Okay, no reminders for {name} yet. Send another strip whenever you're ready.",
    hi: "ठीक है, {name} के लिए अभी कोई रिमाइंडर नहीं। जब चाहें अगली पत्ती भेजें।",
    bn: "ঠিক আছে, {name}-এর জন্য এখন কোনো রিমাইন্ডার নেই। যখন খুশি পরের পাতা পাঠান।",
  },
  limit_reached: {
    review: "not_medical",
    en: "The free plan keeps 3 medicines. The Family plan (₹149 a month or ₹1,199 a year) keeps as many as you need.",
    hi: "फ़्री प्लान में 3 दवाइयाँ रहती हैं। फ़ैमिली प्लान (₹149 महीना या ₹1,199 साल) में जितनी चाहें।",
    bn: "ফ্রি প্ল্যানে ৩টে ওষুধ রাখা যায়। ফ্যামিলি প্ল্যানে (মাসে ₹149 বা বছরে ₹1,199) যত খুশি।",
  },
  help_menu: {
    review: "not_medical",
    en: "Send a strip photo to add a medicine.\nType \"what is this\" and send a photo of a loose piece to check it.\nType STOP to stop messages.",
    hi: "दवा जोड़ने के लिए पत्ती की फ़ोटो भेजें।\nकिसी टुकड़े को पहचानने के लिए \"यह कौन सी है\" लिखें और फ़ोटो भेजें।\nमैसेज बंद करने के लिए STOP लिखें।",
    bn: "ওষুধ যোগ করতে পাতার ছবি পাঠান।\nকোনো টুকরো চিনতে \"এটা কোনটা\" লিখে ছবি পাঠান।\nমেসেজ বন্ধ করতে STOP লিখুন।",
  },
  reminder: {
    review: "pending",
    en: "{slot} medicines for {patient}:\n{list}\nTap Taken when done.",
    hi: "{patient} की {slot} की दवाइयाँ:\n{list}\nलेने के बाद 'ले ली' दबाएँ।",
    bn: "{patient}-এর {slot}-এর ওষুধ:\n{list}\nখাওয়ার পর 'খেয়েছি' চাপুন।",
  },
  dose_taken_ack: {
    review: "not_medical",
    en: "Noted. Thank you.",
    hi: "नोट कर लिया। धन्यवाद।",
    bn: "লিখে রাখলাম। ধন্যবাদ।",
  },
  dose_snoozed_ack: {
    review: "not_medical",
    en: "I'll remind you again in 30 minutes.",
    hi: "30 मिनट बाद फिर याद दिलाऊँगा।",
    bn: "৩০ মিনিট পরে আবার মনে করাব।",
  },
  dose_skipped_ack: {
    review: "pending",
    en: "Noted as skipped. Your family will see this.",
    hi: "छोड़ी गई के रूप में नोट किया। आपके परिवार को यह दिखेगा।",
    bn: "বাদ দেওয়া হিসেবে লিখে রাখলাম। আপনার পরিবার এটা দেখতে পাবে।",
  },
  escalate_caregiver: {
    review: "pending",
    en: "{patient} hasn't confirmed the {slot} medicines yet:\n{list}\nPlease check in with them.",
    hi: "{patient} ने {slot} की दवाइयों की पुष्टि अभी तक नहीं की:\n{list}\nएक बार उनसे पूछ लें।",
    bn: "{patient} এখনও {slot}-এর ওষুধ নিশ্চিত করেননি:\n{list}\nএকবার ওঁর খোঁজ নিন।",
  },
  expiry_30: {
    review: "pending",
    en: "{name} (batch {batch}) expires at the end of {expiry}. Finish or replace it before then.",
    hi: "{name} (बैच {batch}) {expiry} के आख़िर में एक्सपायर होगी। उससे पहले ख़त्म करें या बदल लें।",
    bn: "{name} (ব্যাচ {batch})-এর মেয়াদ {expiry}-এর শেষে ফুরোবে। তার আগে শেষ করুন বা বদলে নিন।",
  },
  expiry_7: {
    review: "pending",
    en: "{name} (batch {batch}) expires in a few days, at the end of {expiry}.",
    hi: "{name} (बैच {batch}) कुछ ही दिनों में, {expiry} के आख़िर में एक्सपायर होगी।",
    bn: "{name} (ব্যাচ {batch})-এর মেয়াদ কয়েক দিনের মধ্যে, {expiry}-এর শেষে ফুরোবে।",
  },
  expired: {
    review: "pending",
    en: "{name} (batch {batch}) expired at the end of {expiry}. Don't use it. Set it aside to throw away.",
    hi: "{name} (बैच {batch}) {expiry} के आख़िर में एक्सपायर हो चुकी है। इसे इस्तेमाल न करें। फेंकने के लिए अलग रखें।",
    bn: "{name} (ব্যাচ {batch})-এর মেয়াদ {expiry}-এর শেষে ফুরিয়ে গেছে। এটা ব্যবহার করবেন না। ফেলে দেওয়ার জন্য আলাদা রাখুন।",
  },
  refill_low: {
    review: "pending",
    en: "{name} has about {days} days left. Time to buy more.",
    hi: "{name} लगभग {days} दिन की बची है। और ख़रीदने का समय है।",
    bn: "{name} আর প্রায় {days} দিনের আছে। আরও কেনার সময় হয়েছে।",
  },
  identify_prompt: {
    review: "not_medical",
    en: "Send a photo of the piece, with the printed side up if there is one.",
    hi: "टुकड़े की फ़ोटो भेजें, अगर कुछ छपा है तो वह हिस्सा ऊपर रखें।",
    bn: "টুকরোটার ছবি পাঠান, কিছু ছাপা থাকলে সেই দিকটা উপরে রাখুন।",
  },
  identify_answer: {
    review: "pending",
    en: "This looks like {name}, from your cabinet.\n{schedule}\nIf you're unsure, check with your chemist.",
    hi: "यह आपकी अलमारी की {name} लगती है।\n{schedule}\nशक हो तो केमिस्ट से पूछ लें।",
    bn: "এটা আপনার তাকের {name} মনে হচ্ছে।\n{schedule}\nসন্দেহ থাকলে কেমিস্টকে জিজ্ঞেস করুন।",
  },
  identify_answer_expired: {
    review: "pending",
    en: "This looks like {name}, but that strip expired at the end of {expiry}. Don't take it.",
    hi: "यह {name} लगती है, लेकिन वह पत्ती {expiry} के आख़िर में एक्सपायर हो चुकी है। इसे न लें।",
    bn: "এটা {name} মনে হচ্ছে, কিন্তু সেই পাতার মেয়াদ {expiry}-এর শেষে ফুরিয়ে গেছে। এটা খাবেন না।",
  },
  identify_ask_chemist: {
    review: "pending",
    en: "I'm not sure which medicine this is. Please ask your chemist or your family before taking it.",
    hi: "मुझे पक्का नहीं पता यह कौन सी दवा है। लेने से पहले अपने केमिस्ट या परिवार से पूछें।",
    bn: "এটা কোন ওষুধ, আমি নিশ্চিত নই। খাওয়ার আগে আপনার কেমিস্ট বা পরিবারকে জিজ্ঞেস করুন।",
  },
  identify_not_in_cabinet: {
    review: "pending",
    en: "This doesn't look like any medicine in your cabinet. Don't take it until your chemist checks it.",
    hi: "यह आपकी अलमारी की किसी दवा जैसी नहीं लगती। केमिस्ट से जँचवाए बिना इसे न लें।",
    bn: "এটা আপনার তাকের কোনো ওষুধের মতো লাগছে না। কেমিস্ট না দেখা পর্যন্ত এটা খাবেন না।",
  },
  identify_empty_cabinet: {
    review: "pending",
    en: "Your cabinet has no photographed strips yet, so I can't check pieces. Please ask your chemist.",
    hi: "आपकी अलमारी में अभी कोई फ़ोटो वाली पत्ती नहीं है, इसलिए मैं टुकड़े नहीं पहचान सकता। केमिस्ट से पूछें।",
    bn: "আপনার তাকে এখনও কোনো ছবি তোলা পাতা নেই, তাই টুকরো চিনতে পারব না। কেমিস্টকে জিজ্ঞেস করুন।",
  },
  stopped: {
    review: "not_medical",
    en: "Messages stopped. Send START any time to turn them back on.",
    hi: "मैसेज बंद कर दिए। फिर से चालू करने के लिए कभी भी START भेजें।",
    bn: "মেসেজ বন্ধ করা হয়েছে। আবার চালু করতে যেকোনো সময় START পাঠান।",
  },
  restarted: {
    review: "not_medical",
    en: "Messages are back on.",
    hi: "मैसेज फिर से चालू हैं।",
    bn: "মেসেজ আবার চালু হয়েছে।",
  },
  unsupported: {
    review: "not_medical",
    en: "I can read photos and short replies. Type help to see what I can do.",
    hi: "मैं फ़ोटो और छोटे जवाब पढ़ सकता हूँ। मैं क्या कर सकता हूँ, देखने के लिए help लिखें।",
    bn: "আমি ছবি আর ছোট উত্তর পড়তে পারি। আমি কী করতে পারি দেখতে help লিখুন।",
  },
  error_generic: {
    review: "not_medical",
    en: "Something went wrong on my side. Please send that again in a minute.",
    hi: "मेरी तरफ़ से कुछ गड़बड़ हुई। एक मिनट बाद फिर भेजें।",
    bn: "আমার দিকে কিছু সমস্যা হয়েছে। এক মিনিট পরে আবার পাঠান।",
  },
  digest_weekly: {
    review: "pending",
    en: "This week for {patient}: {taken} of {total} doses confirmed, {missed} missed.\n{extra}",
    hi: "इस हफ़्ते {patient}: {total} में से {taken} खुराक की पुष्टि, {missed} छूटीं।\n{extra}",
    bn: "এই সপ্তাহে {patient}: {total}টার মধ্যে {taken}টা ডোজ নিশ্চিত, {missed}টা বাদ।\n{extra}",
  },
  consent: {
    review: "pending",
    en: "Patti Pehchaan keeps photos of your medicines, their names, batch and expiry, and the schedule you set, so it can label them and remind you. Only family members you add can see them. Is that okay?",
    hi: "Patti Pehchaan आपकी दवाइयों की फ़ोटो, उनके नाम, बैच, एक्सपायरी और आपका तय किया समय सँभालकर रखता है, ताकि लेबल बना सके और याद दिला सके। इन्हें सिर्फ़ वही परिवार वाले देख सकते हैं जिन्हें आप जोड़ें। क्या यह ठीक है?",
    bn: "Patti Pehchaan আপনার ওষুধের ছবি, নাম, ব্যাচ, মেয়াদ আর আপনার ঠিক করা সময় রেখে দেয়, যাতে লেবেল বানাতে ও মনে করাতে পারে। শুধু আপনি যাঁদের যোগ করবেন সেই পরিবারের লোকেরাই দেখতে পাবেন। এতে আপনি রাজি?",
  },
  consent_declined: {
    review: "pending",
    en: "Okay, nothing is saved. Send Hi any time if you change your mind.",
    hi: "ठीक है, कुछ भी सेव नहीं हुआ। मन बदले तो कभी भी Hi भेजें।",
    bn: "ঠিক আছে, কিছুই সেভ হয়নি। মত বদলালে যেকোনো সময় Hi পাঠান।",
  },
  duplicate_salt_warning: {
    review: "pending",
    en: "{name} has the same medicine ({salt}) as {other}, already in your cabinet. Please check with your doctor that both are meant to be taken.",
    hi: "{name} में वही दवा ({salt}) है जो आपकी अलमारी की {other} में है। डॉक्टर से पक्का कर लें कि दोनों लेनी हैं।",
    bn: "{name}-এ সেই একই ওষুধ ({salt}) আছে যা আপনার তাকের {other}-এ আছে। দুটোই খাওয়ার কথা কিনা ডাক্তারের কাছে নিশ্চিত হয়ে নিন।",
  },
  schedule_none: {
    review: "not_medical",
    en: "No reminder time is set for it yet.",
    hi: "इसके लिए अभी कोई समय तय नहीं है।",
    bn: "এর জন্য এখনও কোনো সময় ঠিক করা নেই।",
  },
  schedule_line: {
    review: "pending",
    en: "Your schedule: {slots}, {food}.",
    hi: "आपका समय: {slots}, {food}।",
    bn: "আপনার সময়: {slots}, {food}।",
  },
  fix_saved: {
    review: "not_medical",
    en: "Updated.",
    hi: "बदल दिया।",
    bn: "বদলে দিলাম।",
  },
  label_expired: { review: "pending", en: "EXPIRED - do not use", hi: "समय सीमा समाप्त - न लें", bn: "মেয়াদ শেষ - খাবেন না" },
  label_no_schedule: { review: "pending", en: "Timing not set. Ask your caregiver.", hi: "समय तय नहीं है। अपने देखभालकर्ता से पूछें।", bn: "সময় ঠিক করা নেই। যত্নকারীকে জিজ্ঞাসা করুন।" },
  label_qty: { review: "pending", en: "{n} each time", hi: "हर बार {n}", bn: "প্রতিবার {n}" },
  label_freq_alternate: { review: "pending", en: "Every other day", hi: "एक दिन छोड़कर", bn: "একদিন পরপর" },
  label_freq_weekly: { review: "pending", en: "Only on set days", hi: "केवल तय दिनों पर", bn: "শুধু নির্দিষ্ট দিনে" },
  qr_ask_chemist: { review: "pending", en: "If you are unsure, ask your chemist.", hi: "अगर शक हो तो अपने केमिस्ट से पूछें।", bn: "সন্দেহ হলে আপনার কেমিস্টকে জিজ্ঞাসা করুন।" },
  qr_not_found: { review: "pending", en: "This page is not available.", hi: "यह पन्ना उपलब्ध नहीं है।", bn: "এই পাতাটি পাওয়া যাচ্ছে না।" },
  qr_unavailable: { review: "pending", en: "Service unavailable. Please try again shortly.", hi: "सेवा अभी उपलब्ध नहीं है। कृपया थोड़ी देर में फिर कोशिश करें।", bn: "পরিষেবা এখন পাওয়া যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।" },
} satisfies Record<string, Entry>;

export type MessageKey = keyof typeof MESSAGES;

/** Short labels: WhatsApp reply buttons allow 20 chars, list rows 24. Tested. */
export const LABELS = {
  btn_confirm: { review: "not_medical", en: "Yes, correct", hi: "हाँ, सही है", bn: "হ্যাঁ, ঠিক আছে" },
  btn_fix: { review: "not_medical", en: "Fix something", hi: "कुछ ठीक करें", bn: "কিছু ঠিক করুন" },
  btn_agree: { review: "not_medical", en: "I agree", hi: "मैं सहमत हूँ", bn: "আমি রাজি" },
  btn_decline: { review: "not_medical", en: "No thanks", hi: "नहीं, धन्यवाद", bn: "না, ধন্যবাদ" },
  btn_taken: { review: "not_medical", en: "Taken", hi: "ले ली", bn: "খেয়েছি" },
  btn_later: { review: "not_medical", en: "Later", hi: "बाद में", bn: "পরে" },
  btn_skip: { review: "not_medical", en: "Skip", hi: "छोड़ें", bn: "বাদ দিন" },
  slot_morning: { review: "pending", en: "Morning", hi: "सुबह", bn: "সকাল" },
  slot_afternoon: { review: "pending", en: "Afternoon", hi: "दोपहर", bn: "দুপুর" },
  slot_night: { review: "pending", en: "Night", hi: "रात", bn: "রাত" },
  slots_mn: { review: "pending", en: "Morning + Night", hi: "सुबह + रात", bn: "সকাল + রাত" },
  slots_man: { review: "pending", en: "Morning+Afternoon+Night", hi: "सुबह+दोपहर+रात", bn: "সকাল+দুপুর+রাত" },
  slots_none: { review: "not_medical", en: "Not now", hi: "अभी नहीं", bn: "এখন না" },
  list_button: { review: "not_medical", en: "Choose times", hi: "समय चुनें", bn: "সময় বেছে নিন" },
  food_before: { review: "pending", en: "Before food", hi: "खाने से पहले", bn: "খাওয়ার আগে" },
  food_after: { review: "pending", en: "After food", hi: "खाने के बाद", bn: "খাওয়ার পরে" },
  food_any: { review: "pending", en: "Doesn't matter", hi: "कभी भी", bn: "যেকোনো সময়" },
  btn_labels: { review: "pending", en: "Print labels", hi: "लेबल प्रिंट करें", bn: "লেবেল প্রিন্ট" },
  lang_en: { review: "not_medical", en: "English", hi: "English", bn: "English" },
  lang_hi: { review: "not_medical", en: "हिन्दी", hi: "हिन्दी", bn: "हिन्दी" },
  lang_bn: { review: "not_medical", en: "বাংলা", hi: "বাংলা", bn: "বাংলা" },
} satisfies Record<string, Entry>;

export type LabelKey = keyof typeof LABELS;

const PLACEHOLDER = /\{(\w+)\}/g;

export function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[1] as string).sort();
}

export function t(lang: Language, key: MessageKey, params: Record<string, string | number> = {}): string {
  const tpl = MESSAGES[key][lang];
  return tpl.replace(PLACEHOLDER, (_, p: string) => {
    const v = params[p];
    if (v === undefined) throw new Error(`i18n: missing param {${p}} for ${key}/${lang}`);
    return String(v);
  });
}

export function label(lang: Language, key: LabelKey): string {
  return LABELS[key][lang];
}

export const slotLabel = (lang: Language, slot: Slot) => label(lang, `slot_${slot}` as LabelKey);
export const foodLabel = (lang: Language, food: Food) => label(lang, `food_${food}` as LabelKey);

/** Every entry whose clinical wording still awaits pharmacist/doctor review. */
export function pendingReview(): string[] {
  const all: Record<string, Entry> = { ...MESSAGES, ...LABELS };
  return Object.entries(all)
    .filter(([, e]) => e.review === "pending")
    .map(([k]) => k);
}

/** Keywords that switch an incoming photo into "what is this piece?" mode. Lowercased match. */
export const IDENTIFY_KEYWORDS = [
  "what is this",
  "which one",
  "identify",
  "kaunsi",
  "kaun si",
  "यह कौन सी है",
  "ये कौन सी है",
  "कौन सी",
  "এটা কোনটা",
  "কোনটা",
  "eta konta",
];
export const LABEL_KEYWORDS = ["labels", "label", "लेबल", "লেবেল"];
export const HELP_KEYWORDS = ["help", "menu", "मदद", "সাহায্য"];
export const STOP_KEYWORDS = ["stop", "रुको", "বন্ধ"];
export const START_KEYWORDS = ["start"];
