// COPY of server/src/platform/terms.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

/**
 * The rules for everybody who plays, in the app (sign-in page and Settings → Terms of use) and on the server's /terms page. The App
 * Store wants them wherever players can write, talk or show pictures: no tolerance for abuse, and an answer to reports
 * within 24 hours. So whoever runs the server really has to look at the reports every day.
 */
export default {
  title: ['Terms of use', 'பயன்பாட்டு விதிமுறைகள்', 'उपयोग की शर्तें'],
  sub: ['The rules for playing with others', 'மற்றவர்களுடன் விளையாடுவதற்கான விதிகள்', 'दूसरों के साथ खेलने के नियम'],

  'kind.title': ['Be kind', 'அன்பாக இருங்கள்', 'अच्छा व्यवहार करें'],
  'kind.text': [
    'No insults, threats, hate, sexual content or harassment: not in names, pictures, messages or voice chat. No cheating, and no pretending to be somebody else. We don’t tolerate any of it.',
    'அவமதிப்பு, மிரட்டல், வெறுப்பு, பாலியல் உள்ளடக்கம், தொல்லை எதுவும் கூடாது: பெயர்கள், படங்கள், செய்திகள், குரல் அரட்டை எதிலும் கூடாது. ஏமாற்றுவதும் வேறொருவராக நடிப்பதும் கூடாது. இவை எதையும் நாங்கள் பொறுத்துக்கொள்ள மாட்டோம்.',
    'अपमान, धमकी, नफ़रत, यौन सामग्री या परेशान करना मना है: नामों, तस्वीरों, संदेशों और वॉइस चैट, कहीं भी। धोखाधड़ी करना और कोई और बनने का दिखावा करना भी मना है। हम इनमें से कुछ भी बर्दाश्त नहीं करते।',
  ],

  'reports.title': ['If somebody breaks this', 'யாராவது இதை மீறினால்', 'अगर कोई इसे तोड़े'],
  'reports.text': [
    'You can mute, block and report every player, and a host can remove players from the room. We look at reports within 24 hours, take away what doesn’t belong here, and shut out whoever put it there.',
    'எந்த வீரரையும் நீங்கள் ஒலியடக்கலாம், தடுக்கலாம், புகாரளிக்கலாம். அறையின் ஹோஸ்ட் வீரர்களை வெளியேற்றலாம். புகார்களை 24 மணி நேரத்திற்குள் பார்ப்போம், இங்கே பொருந்தாததை நீக்குவோம், அதைச் செய்தவரை வெளியேற்றுவோம்.',
    'आप हर खिलाड़ी को म्यूट, ब्लॉक और रिपोर्ट कर सकते हैं, और होस्ट खिलाड़ियों को कमरे से हटा सकता है। हम रिपोर्ट 24 घंटे के अंदर देखते हैं, जो यहाँ नहीं होना चाहिए उसे हटाते हैं, और उसे डालने वाले को बाहर कर देते हैं।',
  ],

  'yours.title': ['Your pictures and texts', 'உங்கள் படங்களும் எழுத்துகளும்', 'आपकी तस्वीरें और लिखी बातें'],
  'yours.text': [
    'They stay yours. Only use pictures you are allowed to use. The players you share them with can see them in the game.',
    'அவை உங்களுடையவையே. பயன்படுத்த அனுமதி உள்ள படங்களை மட்டும் பயன்படுத்துங்கள். நீங்கள் யாருடன் பகிர்கிறீர்களோ, அந்த வீரர்கள் அவற்றை ஆட்டத்தில் பார்க்கலாம்.',
    'वे आपकी ही रहती हैं। सिर्फ़ वही तस्वीरें इस्तेमाल करें जिनकी आपको इजाज़त है। जिन खिलाड़ियों के साथ आप उन्हें बाँटते हैं, वे उन्हें गेम में देख सकते हैं।',
  ],

  'game.title': ['It is a game', 'இது ஒரு விளையாட்டு', 'यह एक खेल है'],
  'game.text': [
    'Retro Game is free. Points, cards and rupees in the games are only for fun: they have no value, can’t be bought and are never paid out.',
    'Retro Game இலவசம். ஆட்டங்களில் வரும் புள்ளிகள், கார்டுகள், ரூபாய் எல்லாம் பொழுதுபோக்குக்கு மட்டுமே: அவற்றுக்கு மதிப்பு இல்லை, வாங்க முடியாது, பணமாகவும் தரப்படாது.',
    'Retro Game मुफ़्त है। गेम के अंक, कार्ड और रुपये सिर्फ़ मज़े के लिए हैं: उनकी कोई कीमत नहीं, उन्हें ख़रीदा नहीं जा सकता और उनके बदले कभी पैसे नहीं मिलते।',
  ],

  'account.title': ['Your account', 'உங்கள் கணக்கு', 'आपका खाता'],
  'account.text': [
    'Keep your password to yourself. If you are too young in your country to have an account of your own, ask a parent first. You can delete your account in the settings at any time.',
    'உங்கள் கடவுச்சொல்லை யாரிடமும் சொல்லாதீர்கள். உங்கள் நாட்டில் சொந்தக் கணக்கு வைத்திருக்க உங்களுக்கு வயது போதாவிட்டால், முதலில் பெற்றோரிடம் கேளுங்கள். உங்கள் கணக்கை எப்போது வேண்டுமானாலும் அமைப்புகளில் நீக்கலாம்.',
    'अपना पासवर्ड किसी को न बताएँ। अगर आपके देश में अपना खाता रखने के लिए आपकी उम्र कम है, तो पहले माता-पिता से पूछें। आप सेटिंग्स में कभी भी अपना खाता मिटा सकते हैं।',
  ],

  'care.title': ['What we can’t promise', 'நாங்கள் உறுதியளிக்க முடியாதவை', 'जिसका वादा हम नहीं कर सकते'],
  'care.text': [
    'We look after the game and its server, but something can fail, change or end. If these terms change, you find the new text here.',
    'ஆட்டத்தையும் அதன் சர்வரையும் கவனித்துக்கொள்கிறோம். ஆனாலும் ஏதாவது பழுதாகலாம், மாறலாம், முடிவடையலாம். இந்த விதிமுறைகள் மாறினால், புதிய உரை இங்கே இருக்கும்.',
    'हम गेम और उसके सर्वर का ध्यान रखते हैं, लेकिन कुछ ख़राब हो सकता है, बदल सकता है या बंद हो सकता है। अगर ये शर्तें बदलती हैं, तो नया पाठ यहीं मिलेगा।',
  ],
};
