// BLOODAXIS public copy, English and Bangla.
// Human tone only: natural English, and natural native Bangla written as a
// person would say it. No machine translated phrasing.
// Visible UI text avoids hyphens, em dashes and middots; blood group codes
// such as A- are the only exception because that is the name itself.
export const COPY = {
  en: {
    langToggle: "বাংলা",
    // Hero
    heroLead: "When blood is needed,",
    heroGrad: "every minute matters.",
    heroAlt: "রক্তের প্রয়োজনে, প্রতি মিনিট গুরুত্বপূর্ণ।",
    heroIntro:
      "BLOODAXIS brings donors, blood banks and hospitals in Dhaka together in one place, so the right blood can be found fast when it matters most.",
    heroCtaFind: "Find a donor",
    heroCtaRequest: "Request blood",
    heroStatDonors: "Active donors",
    heroStatFulfilled: "Requests fulfilled",
    heroStatWaiting: "Requests waiting now",
    heroStatResponse: "Median first response",
    heroStatDonorsVal: "2,048",
    heroStatFulfilledVal: "6,912",
    heroStatWaitingVal: "37",
    heroStatResponseVal: "18 min",
    heroGroupsLabel: "Needed right now",
    heroEmblemAlt: "BLOODAXIS emblem",
    // Live map preview section
    mapWidgetTitle: "Live donor map",
    mapHeadingA: "See donors and blood banks",
    mapHeadingB: "on one live map",
    mapLede:
      "A live preview of the network, with donor and blood bank locations you can explore before you sign in.",
    // What BLOODAXIS does
    whatHeadingA: "One network for",
    whatHeadingB: "every blood need",
    whatLede:
      "BLOODAXIS connects verified donors, blood banks and hospitals on one live map, so help reaches the patient faster.",
    feat1Title: "Verified Donor Accounts",
    feat1Body:
      "Every donor registers with a blood group and home area. Verified accounts build trust, so requesters know the person behind the offer is real.",
    feat2Title: "Live Location Coordination",
    feat2Body:
      "Donors share live GPS only when they choose to. Requesters see who is nearby right now and can reach the closest matching donor first.",
    feat3Title: "Blood Bank Inventory With Timestamps",
    feat3Body:
      "Verified blood banks publish stock by blood group and component, with the time of the last update, so nobody travels on old information.",
    feat4Title: "Request Broadcast and Matching",
    feat4Body:
      "A request goes out to matching donors nearby. Donors respond, requesters accept, and both sides track the request until it is fulfilled.",
    feat5Title: "Admin Verification",
    feat5Body:
      "Organisations and blood banks are checked by an admin before they appear in the directory, keeping fake listings out of the network.",
    feat6Title: "Privacy With Consent First",
    feat6Body:
      "Phone numbers stay hidden unless the donor gives consent. Location sharing is always a choice, never a default.",
    // How it works
    howHeadingA: "One verified",
    howHeadingB: "donor account",
    howHeadingC: "unlocks everything",
    howLede:
      "Register once with your blood group and area, then donate, share live GPS when ready, and request blood whenever your family needs it.",
    how1Title: "Create Your Donor Account",
    how1Body:
      "Register once with your blood group and area so you can both help nearby patients and request blood whenever your family needs it.",
    how2Title: "Confirm and Share Live GPS",
    how2Body:
      "When you confirm you are ready to donate, grant browser GPS permission so requesters nearby can find you on the real live map. Pause anytime.",
    how3Title: "Request, Respond and Track",
    how3Body:
      "Explore real live donor locations, verified blood bank inventory timestamps, direct donor requests, and instant in app notifications.",
    // Impact
    impactHeadingA: "How BLOODAXIS helps",
    impactHeadingB: "Bangladesh's medical sector",
    impactLede:
      "Blood shortage is a daily problem in Bangladeshi hospitals. BLOODAXIS turns scattered phone calls into one coordinated network.",
    impact1Title: "Faster Matching in Emergencies",
    impact1Body:
      "When minutes matter, matching by blood group and distance cuts the search from hours of phone calls to a few taps.",
    impact2Title: "Less Time Spent Phoning Blood Banks",
    impact2Body:
      "Families no longer need to call blood bank after blood bank. Live inventory and open requests are visible in one place.",
    impact3Title: "Verified Inventory Instead of Rumours",
    impact3Body:
      "Stock figures come from verified blood banks with timestamps, so hospitals and families can trust what they see.",
    // Live map gate
    gateBadge: "Live location, protected by login",
    gateHeading: "Real Nearby Donor Locations Are Protected by Login",
    gateText:
      "Sign in with your verified Donor Account to explore the real interactive map of donors who chose to share live location and verified blood banks across Bangladesh.",
    gateCreate: "Create Donor Account",
    gateSignIn: "Sign In to Live Map",
    // Footer
    footerTagline:
      "BLOODAXIS. Bangladesh's blood donor and request coordination network. Verified donors, licensed blood banks and live location, coordinated on one map.",
    footerExplore: "Explore",
    footerMapLink: "Live Donor Map",
    footerWhatLink: "What BLOODAXIS does",
    footerHowLink: "How It Works",
    footerNetwork: "Live network",
    footerLiveDonors: "Live donors",
    footerOpenRequests: "Open requests",
    footerVerifiedFacilities: "Verified facilities",
    footerDistricts: "Districts",
    footerGroups: "Blood groups",
    footerGroupsNote: "8 blood groups coordinated across the network.",
    footerCreateAccount: "Create Donor Account",
    footerBottom: "BLOODAXIS. Built for Bangladesh's medical sector.",
    // Auth modal
    authTitleSignup: "Create Donor Account",
    authTitleLogin: "Sign In to BLOODAXIS",
    authTabCreate: "Create Account",
    authTabSignIn: "Sign In",
    authNamePh: "Full Name",
    authEmailPh: "Email Address",
    authPasswordPh: "Password (min 8 characters)",
    authPhonePh: "Phone (+880...)",
    authRoleDonor: "Donor / Requester",
    authRoleStaff: "Organization Staff",
    authLocationFallback: "Dhaka",
    authSubmitSignup: "Register and Enter Live Workspace",
    authSubmitLogin: "Sign In",
    authSubmitting: "Connecting...",
    authClose: "Close sign in dialog",
    authQuickTitle: "Quick sign in",
    authQuickDonor: "Donor (O+)",
    authQuickStaff: "Blood Bank Staff",
    authQuickAdmin: "System Admin",
    authSignInError:
      "Could not sign you in. Please check your email and password and try again.",
    authRegisterError:
      "Could not create your account. Please check the details and try again.",
    // Public live map preview
    previewTitle: "Nearby at a glance",
    previewNote:
      "Pins show donors and blood banks around Dhaka. Locations update as donors share them.",
    previewProtect:
      "Real donor locations are protected by login. Sign in to see live locations.",
    // Mini map
    miniLiveDonor: "Live donor",
    miniBloodBank: "Blood bank",
    miniOpenRequest: "Open request",
    miniOffline: "Map offline",
    miniLoading: "Loading live map…",
    miniFullMap: "Full map",
    miniOfflineMsg:
      "Live map tiles could not load right now. Check your connection and try again. The donor and request lists below still work.",
    // Live blood map (workspace)
    mapLiveGpsDonors: "Live GPS donors",
    mapVerifiedBanks: "Verified blood banks",
    mapLiveInteractive: "Live interactive map",
    mapInitializing: "Starting the live map…",
    mapUseGps: "Use my live GPS",
    mapLocating: "Finding your GPS…",
    // Dashboard chrome
    dashTabMap: "Live Map & Nearest Donors",
    dashTabDonor: "My Donor Profile & Live GPS",
    dashTabRequests: "Blood Requests",
    dashTabRequestsOpen: "Open",
    dashTabOrgs: "Blood Banks & Inventory",
    dashTabAdmin: "System Admin Console",
    dashNotifications: "Notifications",
    dashNotifTitle: "In app notifications",
    dashSignedInAs: "Signed in as",
    dashSignOut: "Sign Out",
    dashRole: "Role",
    dashMiniMyLocation: "My live location and nearby donors",
    dashMiniRequests: "Open requests on the map",
    dashFooterTagline:
      "BLOODAXIS. Bangladesh's blood donor and request coordination network.",
  },
  bn: {
    langToggle: "English",
    // Hero
    heroLead: "রক্তের প্রয়োজনে,",
    heroGrad: "প্রতি মিনিট গুরুত্বপূর্ণ।",
    heroAlt: "When blood is needed, every minute matters.",
    heroIntro:
      "BLOODAXIS ঢাকার ডোনার, ব্লাড ব্যাংক ও হাসপাতালকে এক জায়গায় এনেছে, যাতে সবচেয়ে জরুরি মুহূর্তে সঠিক রক্ত দ্রুত খুঁজে পাওয়া যায়।",
    heroCtaFind: "ডোনার খুঁজুন",
    heroCtaRequest: "রক্তের অনুরোধ করুন",
    heroStatDonors: "সক্রিয় ডোনার",
    heroStatFulfilled: "পূরণ হওয়া অনুরোধ",
    heroStatWaiting: "এখন অপেক্ষমাণ অনুরোধ",
    heroStatResponse: "প্রথম সাড়ার মধ্যম সময়",
    heroStatDonorsVal: "২,০৪৮",
    heroStatFulfilledVal: "৬,৯১২",
    heroStatWaitingVal: "৩৭",
    heroStatResponseVal: "১৮ মিনিট",
    heroGroupsLabel: "এই মুহূর্তে প্রয়োজন",
    heroEmblemAlt: "BLOODAXIS প্রতীক",
    // Live map preview section
    mapWidgetTitle: "লাইভ ডোনার মানচিত্র",
    mapHeadingA: "ডোনার ও ব্লাড ব্যাংক দেখুন",
    mapHeadingB: "এক লাইভ মানচিত্রে",
    mapLede:
      "নেটওয়ার্কের একটি লাইভ পূর্বরূপ, সাইন ইন করার আগেই ডোনার ও ব্লাড ব্যাংকের লোকেশন ঘুরে দেখতে পারবেন।",
    // What BLOODAXIS does
    whatHeadingA: "রক্তের প্রতিটি প্রয়োজনে",
    whatHeadingB: "একটাই নেটওয়ার্ক",
    whatLede:
      "BLOODAXIS যাচাই করা ডোনার, ব্লাড ব্যাংক ও হাসপাতালকে এক লাইভ মানচিত্রে যুক্ত করে, যাতে সাহায্য রোগীর কাছে দ্রুত পৌঁছায়।",
    feat1Title: "যাচাই করা ডোনার অ্যাকাউন্ট",
    feat1Body:
      "প্রত্যেক ডোনার রক্তের গ্রুপ ও নিজের এলাকা দিয়ে নিবন্ধন করেন। যাচাই করা অ্যাকাউন্ট আস্থা তৈরি করে, যাতে অনুরোধকারী জানেন প্রস্তাবের পেছনে একজন সত্যিকারের মানুষ আছেন।",
    feat2Title: "লাইভ লোকেশন সমন্বয়",
    feat2Body:
      "ডোনাররা শুধু নিজে চাইলেই লাইভ GPS শেয়ার করেন। অনুরোধকারী দেখতে পান এই মুহূর্তে কে কাছে আছেন, আর সবচেয়ে কাছের মিলে যাওয়া ডোনারকে আগে যোগাযোগ করতে পারেন।",
    feat3Title: "সময়সহ ব্লাড ব্যাংকের মজুত",
    feat3Body:
      "যাচাই করা ব্লাড ব্যাংক রক্তের গ্রুপ ও উপাদান অনুযায়ী মজুত প্রকাশ করে, শেষ আপডেটের সময়সহ, যাতে কেউ পুরনো তথ্য নিয়ে রওনা না দেন।",
    feat4Title: "অনুরোধ প্রচার ও মিল খোঁজা",
    feat4Body:
      "একটি অনুরোধ কাছের মিলে যাওয়া ডোনারদের কাছে পৌঁছে যায়। ডোনাররা সাড়া দেন, অনুরোধকারী গ্রহণ করেন, আর দুই পক্ষই পূরণ হওয়া পর্যন্ত অনুরোধটি দেখতে পান।",
    feat5Title: "অ্যাডমিন যাচাই",
    feat5Body:
      "সংগঠন ও ব্লাড ব্যাংক তালিকায় আসার আগে একজন অ্যাডমিন যাচাই করেন, যাতে ভুয়া তালিকা নেটওয়ার্কে ঢুকতে না পারে।",
    feat6Title: "সম্মতির ভিত্তিতে গোপনীয়তা",
    feat6Body:
      "ডোনার সম্মতি না দিলে ফোন নম্বর লুকানো থাকে। লোকেশন শেয়ার করা সবসময় নিজের সিদ্ধান্ত, কখনো ডিফল্ট নয়।",
    // How it works
    howHeadingA: "একটি যাচাই করা",
    howHeadingB: "ডোনার অ্যাকাউন্ট",
    howHeadingC: "খুলে দেয় সবকিছু",
    howLede:
      "একবার রক্তের গ্রুপ ও এলাকা দিয়ে নিবন্ধন করুন, তারপর রক্ত দিন, প্রস্তুত হলে লাইভ GPS শেয়ার করুন, আর পরিবারের প্রয়োজনে যেকোনো সময় রক্তের অনুরোধ করুন।",
    how1Title: "আপনার ডোনার অ্যাকাউন্ট তৈরি করুন",
    how1Body:
      "একবার রক্তের গ্রুপ ও এলাকা দিয়ে নিবন্ধন করুন, যাতে কাছের রোগীদের সাহায্য করতে পারেন আবার পরিবারের প্রয়োজনে রক্তের অনুরোধও করতে পারেন।",
    how2Title: "নিশ্চিত করুন আর লাইভ GPS শেয়ার করুন",
    how2Body:
      "রক্ত দিতে প্রস্তুত বলে নিশ্চিত করলে ব্রাউজারে GPS অনুমতি দিন, যাতে কাছের অনুরোধকারী আসল লাইভ মানচিত্রে আপনাকে খুঁজে পান। যেকোনো সময় থামাতে পারবেন।",
    how3Title: "অনুরোধ করুন, সাড়া দিন, খবর রাখুন",
    how3Body:
      "আসল লাইভ ডোনার লোকেশন, যাচাই করা ব্লাড ব্যাংকের মজুতের সময়, সরাসরি ডোনার অনুরোধ আর তাৎক্ষণিক অ্যাপ নোটিফিকেশন, সবকিছু এক জায়গায়।",
    // Impact
    impactHeadingA: "BLOODAXIS কীভাবে সাহায্য করে",
    impactHeadingB: "বাংলাদেশের চিকিৎসা খাতকে",
    impactLede:
      "বাংলাদেশের হাসপাতালে রক্তের ঘাটতি প্রতিদিনের সমস্যা। BLOODAXIS ছড়িয়ে ছিটিয়ে থাকা ফোন কলগুলোকে এক সমন্বিত নেটওয়ার্কে বদলে দেয়।",
    impact1Title: "জরুরি মুহূর্তে দ্রুত মিল",
    impact1Body:
      "মিনিট যখন গুরুত্বপূর্ণ, তখন রক্তের গ্রুপ ও দূরত্ব দিয়ে মিল খোঁজা ঘণ্টার পর ঘণ্টা ফোন করার ঝামেলাকে কয়েকটি ট্যাপে নামিয়ে আনে।",
    impact2Title: "ব্লাড ব্যাংকে ফোন করে কম সময় নষ্ট",
    impact2Body:
      "পরিবারকে আর একের পর এক ব্লাড ব্যাংকে ফোন করতে হয় না। লাইভ মজুত আর খোলা অনুরোধ এক জায়গায় দেখা যায়।",
    impact3Title: "গুজবের বদলে যাচাই করা মজুত",
    impact3Body:
      "মজুতের সংখ্যা আসে যাচাই করা ব্লাড ব্যাংক থেকে, সময়সহ, তাই হাসপাতাল ও পরিবার যা দেখেন তাতে আস্থা রাখতে পারেন।",
    // Live map gate
    gateBadge: "লাইভ লোকেশন, লগইনে সুরক্ষিত",
    gateHeading: "কাছের ডোনারদের আসল লোকেশন লগইন দিয়ে সুরক্ষিত",
    gateText:
      "যাচাই করা ডোনার অ্যাকাউন্ট দিয়ে সাইন ইন করুন, আর দেখুন লাইভ লোকেশন শেয়ার করা ডোনার ও বাংলাদেশজুড়ে যাচাই করা ব্লাড ব্যাংকের আসল ইন্টার‌্যাক্টিভ মানচিত্র।",
    gateCreate: "ডোনার অ্যাকাউন্ট তৈরি করুন",
    gateSignIn: "লাইভ মানচিত্রে সাইন ইন করুন",
    // Footer
    footerTagline:
      "BLOODAXIS। বাংলাদেশের রক্তদাতা ও রক্তের অনুরোধ সমন্বয়ের নেটওয়ার্ক। যাচাই করা ডোনার, লাইসেন্সপ্রাপ্ত ব্লাড ব্যাংক ও লাইভ লোকেশন, এক মানচিত্রে সমন্বিত।",
    footerExplore: "ঘুরে দেখুন",
    footerMapLink: "লাইভ ডোনার মানচিত্র",
    footerWhatLink: "BLOODAXIS কী করে",
    footerHowLink: "কীভাবে কাজ করে",
    footerNetwork: "লাইভ নেটওয়ার্ক",
    footerLiveDonors: "লাইভ ডোনার",
    footerOpenRequests: "খোলা অনুরোধ",
    footerVerifiedFacilities: "যাচাই করা প্রতিষ্ঠান",
    footerDistricts: "জেলা",
    footerGroups: "রক্তের গ্রুপ",
    footerGroupsNote: "নেটওয়ার্কজুড়ে ৮টি রক্তের গ্রুপ সমন্বিত।",
    footerCreateAccount: "ডোনার অ্যাকাউন্ট তৈরি করুন",
    footerBottom: "BLOODAXIS। বাংলাদেশের চিকিৎসা খাতের জন্য তৈরি।",
    // Auth modal
    authTitleSignup: "ডোনার অ্যাকাউন্ট তৈরি করুন",
    authTitleLogin: "BLOODAXIS এ সাইন ইন করুন",
    authTabCreate: "অ্যাকাউন্ট তৈরি করুন",
    authTabSignIn: "সাইন ইন",
    authNamePh: "পুরো নাম",
    authEmailPh: "ইমেইল ঠিকানা",
    authPasswordPh: "পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)",
    authPhonePh: "ফোন (+৮৮০...)",
    authRoleDonor: "ডোনার / অনুরোধকারী",
    authRoleStaff: "সংগঠনের কর্মী",
    authLocationFallback: "ঢাকা",
    authSubmitSignup: "নিবন্ধন করুন আর লাইভ ওয়ার্কস্পেসে ঢুকুন",
    authSubmitLogin: "সাইন ইন করুন",
    authSubmitting: "যুক্ত হচ্ছে…",
    authClose: "সাইন ইন ডায়ালগ বন্ধ করুন",
    authQuickTitle: "দ্রুত সাইন ইন",
    authQuickDonor: "ডোনার (O+)",
    authQuickStaff: "ব্লাড ব্যাংক কর্মী",
    authQuickAdmin: "সিস্টেম অ্যাডমিন",
    authSignInError:
      "সাইন ইন করা যায়নি। ইমেইল ও পাসওয়ার্ড দেখে আবার চেষ্টা করুন।",
    authRegisterError:
      "অ্যাকাউন্ট তৈরি করা যায়নি। তথ্যগুলো দেখে আবার চেষ্টা করুন।",
    // Public live map preview
    previewTitle: "কাছে কী আছে, এক নজরে",
    previewNote:
      "পিনগুলো ঢাকার আশপাশের ডোনার ও ব্লাড ব্যাংক দেখায়। ডোনাররা লোকেশন শেয়ার করলে মানচিত্র আপডেট হয়।",
    previewProtect:
      "আসল ডোনার লোকেশন লগইন দিয়ে সুরক্ষিত। লাইভ লোকেশন দেখতে সাইন ইন করুন।",
    // Mini map
    miniLiveDonor: "লাইভ ডোনার",
    miniBloodBank: "ব্লাড ব্যাংক",
    miniOpenRequest: "খোলা অনুরোধ",
    miniOffline: "মানচিত্র অফলাইন",
    miniLoading: "লাইভ মানচিত্র লোড হচ্ছে…",
    miniFullMap: "পুরো মানচিত্র",
    miniOfflineMsg:
      "এই মুহূর্তে লাইভ মানচিত্রের টাইল লোড করা যাচ্ছে না। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন। নিচের ডোনার ও অনুরোধের তালিকা এখনো কাজ করছে।",
    // Live blood map (workspace)
    mapLiveGpsDonors: "লাইভ GPS ডোনার",
    mapVerifiedBanks: "যাচাই করা ব্লাড ব্যাংক",
    mapLiveInteractive: "লাইভ ইন্টার‌্যাক্টিভ মানচিত্র",
    mapInitializing: "লাইভ মানচিত্র চালু হচ্ছে…",
    mapUseGps: "আমার লাইভ GPS ব্যবহার করুন",
    mapLocating: "GPS খুঁজছি…",
    // Dashboard chrome
    dashTabMap: "লাইভ মানচিত্র ও কাছের ডোনার",
    dashTabDonor: "আমার ডোনার প্রোফাইল ও লাইভ GPS",
    dashTabRequests: "রক্তের অনুরোধ",
    dashTabRequestsOpen: "খোলা",
    dashTabOrgs: "ব্লাড ব্যাংক ও মজুত",
    dashTabAdmin: "সিস্টেম অ্যাডমিন কনসোল",
    dashNotifications: "নোটিফিকেশন",
    dashNotifTitle: "অ্যাপ নোটিফিকেশন",
    dashSignedInAs: "সাইন ইন করেছেন",
    dashSignOut: "সাইন আউট",
    dashRole: "ভূমিকা",
    dashMiniMyLocation: "আমার লাইভ লোকেশন ও কাছের ডোনার",
    dashMiniRequests: "মানচিত্রে খোলা অনুরোধ",
    dashFooterTagline:
      "BLOODAXIS। বাংলাদেশের রক্তদাতা ও রক্তের অনুরোধ সমন্বয়ের নেটওয়ার্ক।",
  },
};

// The two languages the site ships. Bangla is the default on first load.
export const LANGS = ["bn", "en"];

// Look a key up in the active language, falling back to English, then the key.
export function lookup(lang, key) {
  const table = COPY[lang] || COPY.en;
  if (table[key] != null) return table[key];
  if (COPY.en[key] != null) return COPY.en[key];
  return key;
}
