// COPY of server/src/platform/privacy.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

/**
 * What Retro Game keeps and what it doesn't, in the app (Settings → Privacy) and on the server's /privacy page.
 * It has to stay true: when something new is stored or sent, say it here.
 */
export default {
  title: ['Privacy', 'தனியுரிமை', 'निजता'],
  sub: ['What Retro Game keeps, and what it doesn’t', 'Retro Game எதைச் சேமிக்கிறது, எதைச் சேமிப்பதில்லை', 'Retro Game क्या रखता है और क्या नहीं'],

  'account.title': ['Your account', 'உங்கள் கணக்கு', 'आपका खाता'],
  'account.text': [
    'Your username, your email, your password in a form nobody can read, when you signed up and last signed in, and your settings. We only write to your email when you confirm it or forget your password, and Google (Firebase) sends those emails for us. The link for a new password opens a page of Google’s, where you type it; after your next sign-in Google doesn’t keep it. If you use Google to sign in, we also get your name, email and picture from Google, and never your Google password. With Sign in with Apple we get your name and an email address, and you can hide your own one there. For every phone that is signed in we keep its name, the version of the app and when it was last used; you see them in the settings and can sign them out there.',
    'உங்கள் பயனர்பெயர், மின்னஞ்சல், யாரும் படிக்க முடியாத வடிவில் கடவுச்சொல், எப்போது கணக்கை உருவாக்கினீர்கள், கடைசியாக எப்போது உள்நுழைந்தீர்கள், உங்கள் அமைப்புகள். மின்னஞ்சலை உறுதிசெய்யும்போதும் கடவுச்சொல் மறந்தாலும் மட்டுமே அதற்கு எழுதுவோம். அந்த மின்னஞ்சல்களை Google (Firebase) எங்களுக்காக அனுப்பும். புதிய கடவுச்சொல்லுக்கான இணைப்பு Google இன் பக்கத்தைத் திறக்கும், அங்கே அதை எழுதுவீர்கள்; நீங்கள் அடுத்த முறை உள்நுழைந்த பிறகு Google அதை வைத்திருக்காது. Google மூலம் உள்நுழைந்தால், Google இலிருந்து உங்கள் பெயர், மின்னஞ்சல், படம் ஆகியவை வரும். உங்கள் Google கடவுச்சொல் ஒருபோதும் வராது. Apple மூலம் உள்நுழைந்தால், உங்கள் பெயரும் ஒரு மின்னஞ்சல் முகவரியும் வரும்; உங்கள் சொந்த முகவரியை அங்கே மறைக்கலாம். உள்நுழைந்துள்ள ஒவ்வொரு போனுக்கும் அதன் பெயர், ஆப்பின் பதிப்பு, கடைசியாக எப்போது பயன்படுத்தப்பட்டது என்பதைச் சேமிக்கிறோம்; அமைப்புகளில் அவற்றைப் பார்க்கலாம், அங்கிருந்தே வெளியேற்றலாம்.',
    'आपका यूज़रनेम, आपका ईमेल, आपका पासवर्ड ऐसे रूप में जिसे कोई पढ़ नहीं सकता, आपने खाता कब बनाया और पिछली बार कब साइन इन किया, और आपकी सेटिंग्स। आपके ईमेल पर सिर्फ़ उसकी पुष्टि के समय या पासवर्ड भूलने पर लिखा जाता है। ये ईमेल हमारे लिए Google (Firebase) भेजता है। नए पासवर्ड का लिंक Google का एक पेज खोलता है, जहाँ आप उसे लिखते हैं; आपके अगले साइन इन के बाद Google उसे नहीं रखता। Google से साइन इन करने पर हमें Google से आपका नाम, ईमेल और तस्वीर मिलती है, आपका Google पासवर्ड कभी नहीं। Apple से साइन इन करने पर हमें आपका नाम और एक ईमेल पता मिलता है, और वहाँ आप अपना असली पता छिपा सकते हैं। साइन इन हर फ़ोन का नाम, ऐप का वर्शन और वह पिछली बार कब इस्तेमाल हुआ, हम रखते हैं; सेटिंग्स में आप उन्हें देख सकते हैं और वहीं से साइन आउट कर सकते हैं।',
  ],
  'games.title': ['Your games', 'உங்கள் ஆட்டங்கள்', 'आपके गेम'],
  'games.text': [
    'A room and its match are kept while you play, so that you can come back. After that your totals, your rating and your achievements stay, and for 90 days how each match ended and who played in it. The ranking lists show your names, picture, rating and totals; in the settings you can leave the list for everybody. Matches from older versions of the app are still stored, but the app no longer shows them. The people you play with see your username, your scores and whether you are online. Pictures you choose for your own wrestler cards are kept too, and the players of a match with those cards see them.',
    'நீங்கள் திரும்பி வந்து தொடர, ஆடும் நேரத்தில் அறையும் அதன் ஆட்டமும் சேமிக்கப்படும். அதன் பிறகு உங்கள் மொத்தக் கணக்கு, தரப்புள்ளி, சாதனைகள் இருக்கும். ஒவ்வொரு ஆட்டமும் எப்படி முடிந்தது, யார் ஆடினார்கள் என்பது 90 நாட்கள் இருக்கும். தரவரிசைப் பட்டியல்கள் உங்கள் பெயர்கள், படம், தரப்புள்ளி, மொத்தக் கணக்கைக் காட்டும்; அனைவருக்குமான பட்டியலில் இருந்து அமைப்புகளில் விலகலாம். ஆப்பின் பழைய பதிப்புகளில் ஆடிய ஆட்டங்கள் இன்னும் சேமிப்பில் உள்ளன, ஆனால் ஆப் அவற்றைக் காட்டுவதில்லை. உங்களுடன் ஆடுபவர்கள் உங்கள் பயனர்பெயர், புள்ளிகள், நீங்கள் ஆன்லைனில் இருக்கிறீர்களா என்பதைப் பார்ப்பார்கள். உங்கள் சொந்த மல்யுத்தக் கார்டுகளுக்கு நீங்கள் தேர்ந்தெடுக்கும் படங்களும் சேமிக்கப்படும். அந்தக் கார்டுகளுடன் ஆடுபவர்கள் அவற்றைப் பார்ப்பார்கள்.',
    'खेलते समय कमरा और उसका मैच रखा जाता है, ताकि आप वापस आ सकें। उसके बाद आपका कुल हिसाब, रेटिंग और उपलब्धियाँ रहती हैं, और 90 दिन तक यह कि हर मैच कैसे ख़त्म हुआ और किसने खेला। रैंकिंग सूचियाँ आपके नाम, तस्वीर, रेटिंग और कुल हिसाब दिखाती हैं; सबकी सूची से आप सेटिंग्स में हट सकते हैं। ऐप के पुराने वर्ज़न के मैच अब भी रखे हैं, पर ऐप उन्हें नहीं दिखाता। साथ खेलने वाले आपका यूज़रनेम, आपके अंक और यह देखते हैं कि आप ऑनलाइन हैं या नहीं। अपने पहलवान कार्ड के लिए चुनी गई तस्वीरें भी रखी जाती हैं, और उन कार्ड से खेलने वाले उन्हें देखते हैं।',
  ],
  'friends.title': ['Your friends', 'உங்கள் நண்பர்கள்', 'आपके दोस्त'],
  'friends.text': [
    'We keep who your friends are, whom you have asked, invited, blocked or reported, whom you have played with and how often, and when you were last here. Others can find you by your name or player number and see your picture and your totals. Friends also see whether you are online and in which game; you can switch that off in the settings. Invitations are deleted after 30 days, news after 60. If you allow notifications, we keep your phone’s address for them, and Google (Firebase) and Apple deliver them.',
    'உங்கள் நண்பர்கள் யார், நீங்கள் யாருக்குக் கோரிக்கை அனுப்பினீர்கள், யாரை அழைத்தீர்கள், தடுத்தீர்கள் அல்லது புகார் செய்தீர்கள், யாருடன் எத்தனை முறை ஆடினீர்கள், கடைசியாக எப்போது வந்தீர்கள் என்பதைச் சேமிக்கிறோம். உங்கள் பெயர் அல்லது வீரர் எண்ணை வைத்து மற்றவர்கள் உங்களைக் கண்டுபிடித்து, உங்கள் படத்தையும் மொத்தக் கணக்கையும் பார்க்கலாம். நீங்கள் ஆன்லைனில் இருக்கிறீர்களா, எந்த ஆட்டத்தில் என்பதை நண்பர்களும் பார்ப்பார்கள்; அதை அமைப்புகளில் நிறுத்தலாம். அழைப்புகள் 30 நாட்களிலும், செய்திகள் 60 நாட்களிலும் நீக்கப்படும். அறிவிப்புகளை அனுமதித்தால், அவற்றுக்கான உங்கள் போனின் முகவரியைச் சேமிக்கிறோம்; Google (Firebase), Apple அவற்றைக் கொண்டு சேர்க்கின்றன.',
    'हम यह रखते हैं कि आपके दोस्त कौन हैं, आपने किससे दोस्ती माँगी, किसे बुलाया, ब्लॉक किया या जिसकी शिकायत की, किसके साथ कितनी बार खेला, और आप पिछली बार कब यहाँ थे। दूसरे लोग आपके नाम या खिलाड़ी नंबर से आपको ढूँढ सकते हैं और आपकी तस्वीर और कुल हिसाब देख सकते हैं। दोस्त यह भी देखते हैं कि आप ऑनलाइन हैं या नहीं और किस गेम में; इसे आप सेटिंग्स में बंद कर सकते हैं। बुलावे 30 दिन बाद और खबरें 60 दिन बाद मिटा दी जाती हैं। अगर आप नोटिफ़िकेशन की अनुमति देते हैं, तो हम उनके लिए आपके फ़ोन का पता रखते हैं, और Google (Firebase) और Apple उन्हें पहुँचाते हैं।',
  ],
  'messages.title': ['Your messages', 'உங்கள் செய்திகள்', 'आपके संदेश'],
  'messages.text': [
    'What you write to a friend is kept on our server for 24 hours and then deleted. In the app only the two of you can read it. It travels encrypted, but it is not end-to-end encrypted: if one of you reports a message, we read it and keep it with the report. What is said at a table can be read by everybody at that table and is deleted with the room. You can switch private messages off in the settings.',
    'நண்பருக்கு நீங்கள் எழுதுவது எங்கள் சர்வரில் 24 மணி நேரம் இருக்கும், பிறகு நீக்கப்படும். ஆப்பில் நீங்கள் இருவர் மட்டுமே படிக்க முடியும். அது குறியாக்கத்துடன் அனுப்பப்படுகிறது, ஆனால் எண்ட்-டு-எண்ட் குறியாக்கம் இல்லை: உங்களில் ஒருவர் ஒரு செய்தியைப் புகாரளித்தால், அதை நாங்கள் படிப்போம், புகாருடன் வைத்திருப்போம். மேசையில் பேசுவதை அந்த மேசையில் உள்ள எல்லோரும் படிக்கலாம், அறையுடன் அது நீக்கப்படும். அமைப்புகளில் தனிப்பட்ட செய்திகளை அணைக்கலாம்.',
    'आप दोस्त को जो लिखते हैं, वह हमारे सर्वर पर 24 घंटे रहता है और फिर मिटा दिया जाता है। ऐप में उसे सिर्फ़ आप दोनों पढ़ सकते हैं। वह एन्क्रिप्ट होकर जाता है, लेकिन एंड-टू-एंड एन्क्रिप्टेड नहीं है: आप में से कोई किसी संदेश की शिकायत करे, तो उसे हम पढ़ते हैं और शिकायत के साथ रखते हैं। टेबल पर कही बात उस टेबल के सभी लोग पढ़ सकते हैं और वह कमरे के साथ मिट जाती है। निजी संदेश आप सेटिंग्स में बंद कर सकते हैं।',
  ],
  'voice.title': ['Your voice', 'உங்கள் குரல்', 'आपकी आवाज़'],
  'voice.text': [
    'The microphone is only on while your mic button is on. Your voice goes to the players you are talking to and to nobody else. It is never recorded. When two phones can’t reach each other, it passes through our server, which hands it on and keeps nothing.',
    'உங்கள் மைக் பொத்தான் இயங்கும்போது மட்டுமே மைக்ரோஃபோன் இயங்கும். நீங்கள் பேசும் வீரர்களுக்கு மட்டுமே உங்கள் குரல் போகும், வேறு யாருக்கும் அல்ல. அது ஒருபோதும் பதிவு செய்யப்படாது. இரண்டு போன்கள் நேரடியாக இணைய முடியாதபோது, அது எங்கள் சர்வர் வழியாகச் செல்லும். சர்வர் எதையும் சேமிக்காது.',
    'माइक्रोफ़ोन तभी चालू रहता है जब आपका माइक बटन चालू हो। आपकी आवाज़ सिर्फ़ उन खिलाड़ियों तक जाती है जिनसे आप बात कर रहे हैं, और किसी तक नहीं। वह कभी रिकॉर्ड नहीं होती। जब दो फ़ोन सीधे नहीं जुड़ पाते, तो वह हमारे सर्वर से होकर जाती है, जो कुछ भी नहीं रखता।',
  ],
  'phone.title': ['Only on your phone', 'உங்கள் போனில் மட்டும்', 'सिर्फ़ आपके फ़ोन पर'],
  'phone.text': [
    'Games on one phone, the names of their players, and games against the computer with their results stay on this phone. They go when you remove the app. Your sign-in is kept in the phone’s secure keystore.',
    'ஒரே போனில் ஆடும் ஆட்டங்கள், அவற்றின் வீரர்களின் பெயர்கள், கணினியுடன் ஆடும் ஆட்டங்கள், அவற்றின் முடிவுகள் எல்லாம் இந்த போனிலேயே இருக்கும். ஆப்பை நீக்கினால் அவையும் நீங்கும். உங்கள் உள்நுழைவு போனின் பாதுகாப்பான பெட்டகத்தில் இருக்கும்.',
    'एक फ़ोन पर खेले गए गेम, उनके खिलाड़ियों के नाम, कंप्यूटर के साथ खेले गए गेम और उनके नतीजे इसी फ़ोन पर रहते हैं। ऐप हटाने पर वे भी हट जाते हैं। आपका साइन इन फ़ोन के सुरक्षित कीस्टोर में रहता है।',
  ],
  'problems.title': ['When something goes wrong', 'ஏதாவது தவறாகும்போது', 'जब कुछ गड़बड़ हो'],
  'problems.text': [
    'If the app has a problem, it tells us what went wrong, on which screen, and the version of the app and of the phone’s system. It doesn’t say who you are.',
    'ஆப்பில் சிக்கல் வந்தால், என்ன தவறானது, எந்தத் திரையில், ஆப் மற்றும் போன் மென்பொருளின் பதிப்பு ஆகியவற்றை அது எங்களுக்குச் சொல்லும். நீங்கள் யார் என்பதைச் சொல்லாது.',
    'ऐप में दिक्कत आने पर वह हमें बताता है कि क्या गड़बड़ हुई, किस स्क्रीन पर, और ऐप व फ़ोन के सिस्टम का वर्ज़न। वह यह नहीं बताता कि आप कौन हैं।',
  ],
  'never.title': ['What we don’t do', 'நாங்கள் செய்யாதவை', 'जो हम नहीं करते'],
  'never.text': [
    'No ads, no tracking, and nothing is sold. We don’t ask for your location, your contacts or your files. Only the companies that run our server and database and send our emails handle the data for us.',
    'விளம்பரங்கள் இல்லை, பின்தொடர்தல் இல்லை, எதுவும் விற்கப்படுவதில்லை. உங்கள் இருப்பிடம், தொடர்புகள், கோப்புகள் எதையும் கேட்பதில்லை. எங்கள் சர்வர், தரவுத்தளம், மின்னஞ்சல் ஆகியவற்றை இயக்கும் நிறுவனங்கள் மட்டுமே எங்களுக்காக இந்தத் தரவைக் கையாளும்.',
    'कोई विज्ञापन नहीं, कोई ट्रैकिंग नहीं, और कुछ भी बेचा नहीं जाता। हम आपकी लोकेशन, संपर्क या फ़ाइलें नहीं माँगते। सिर्फ़ वे कंपनियाँ हमारे लिए यह डेटा सँभालती हैं जो हमारा सर्वर, डेटाबेस और ईमेल चलाती हैं।',
  ],
  'delete.title': ['Deleting your account', 'கணக்கை நீக்குதல்', 'खाता मिटाना'],
  'delete.text': [
    'You can delete your account in Settings at any time. Your name, email, password, picture, settings, scores, friends and own cards are gone at once and can’t be brought back. Matches with others from older versions of the app stay stored, without your name. Your private messages go too, on both sides.',
    'அமைப்புகளில் எப்போது வேண்டுமானாலும் உங்கள் கணக்கை நீக்கலாம். உங்கள் பெயர், மின்னஞ்சல், கடவுச்சொல், படம், அமைப்புகள், புள்ளிகள், நண்பர்கள், சொந்தக் கார்டுகள் உடனே நீங்கும். அவற்றைத் திரும்பப் பெற முடியாது. ஆப்பின் பழைய பதிப்புகளில் மற்றவர்களுடன் ஆடிய ஆட்டங்கள் உங்கள் பெயர் இல்லாமல் சேமிப்பில் இருக்கும். உங்கள் தனிப்பட்ட செய்திகளும் இரு பக்கமும் நீக்கப்படும்.',
    'आप सेटिंग्स में कभी भी अपना खाता मिटा सकते हैं। आपका नाम, ईमेल, पासवर्ड, तस्वीर, सेटिंग्स, अंक, दोस्त और अपने कार्ड तुरंत हट जाते हैं और वापस नहीं लाए जा सकते। ऐप के पुराने वर्ज़न में दूसरों के साथ खेले मैच आपके नाम के बिना रखे रहते हैं। आपके निजी संदेश भी दोनों तरफ़ से मिट जाते हैं।',
  ],
};
