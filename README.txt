পিচ্চি নোভা — বাংলা ব্যক্তিগত AI সহকারী
=======================================

এই প্যাকেজে আছে
- Android ও iPhone-এ ইনস্টলযোগ্য responsive PWA
- বাংলা chat, browser-supported speech-to-text ও text-to-speech
- স্থানীয় chat history, কাজের তালিকা এবং JSON backup
- offline app shell; AI উত্তর পেতে ইন্টারনেট ও backend প্রয়োজন
- server-side OpenAI Responses API proxy; API key browser-এ প্রকাশ হয় না
- optional web search, rate limiting, health endpoint ও optional access PIN
- Dockerfile এবং Render deployment blueprint

লোকালি চালানো
1) Node.js 20 বা তার পরের সংস্করণ ইনস্টল করুন।
2) এই ফোল্ডারে terminal খুলে npm start চালান।
3) http://localhost:3000 খুলুন।
4) অনলাইন AI চালাতে OPENAI_API_KEY environment variable সার্ভারে সেট করুন।

Environment variables
- OPENAI_API_KEY: সার্ভারের গোপন API key (অনলাইন AI-এর জন্য প্রয়োজন)
- PICHCHI_ACCESS_PIN: ঐচ্ছিক ব্যক্তিগত PIN; সেট করলে API request-এ PIN দিতে হবে
- OPENAI_MODEL: মডেল; ডিফল্ট gpt-6.2-sol
- OPENAI_WEB_SEARCH: true/false; ডিফল্ট true
- PORT: ডিফল্ট 3000

Render-এ প্রকাশ
1) ZIP extract করে ফোল্ডারটি নিজের Git repository-তে push করুন।
2) Render-এ Blueprint deploy করে render.yaml নির্বাচন করুন।
3) OPENAI_API_KEY এবং PICHCHI_ACCESS_PIN secret হিসেবে যোগ করুন।
4) deploy শেষ হলে Render-এর HTTPS URL খুলে /api/health পরীক্ষা করুন।
5) iPhone-এ Safari > Share > Add to Home Screen; Android Chrome > Install app।

গুরুত্বপূর্ণ সীমাবদ্ধতা
- এটি PWA, signed Android APK বা App Store IPA নয়।
- এই প্যাকেজ থেকে আপনার হোস্টিং অ্যাকাউন্টে deploy করা হয়নি। Public URL ও live AI এখনো সক্রিয় নয়।
- API key ও hosting ছাড়া অনলাইন AI চলবে না; API ব্যবহার আলাদা খরচ তৈরি করতে পারে।
- Offline-এ app shell, স্থানীয় চ্যাট ও কাজের তালিকা চলে; পূর্ণ AI model offline চলে না।
- ভয়েস সুবিধা browser/device support-এর ওপর নির্ভরশীল।
- অন্য ফোনের অ্যাপ নিয়ন্ত্রণ, always-on background listening, push notification, cloud sync ও multi-user login নেই।
- চ্যাট ও কাজ ডিভাইসের browser storage-এ থাকে; JSON backup নিয়মিত export করুন।

নিরাপত্তা
- OPENAI_API_KEY কখনো app.js, index.html বা public repository-তে দেবেন না।
- production-এ শক্তিশালী unique PIN ব্যবহার করুন এবং API usage/budget monitor করুন।

GROQ ONLINE AI SETUP
1. Create a Groq API key at https://console.groq.com/keys.
2. In Render, open this service > Environment > Add Environment Variable.
3. Set Key to GROQ_API_KEY and Value to your private Groq key.
4. Save Changes and wait for the new deployment to finish.
5. Open /api/health on your app URL; provider should say groq and aiConfigured should be true.
Never put the API key in app.js or share it publicly.
