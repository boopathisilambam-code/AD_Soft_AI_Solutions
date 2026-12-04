/* =========================================================
   INVITATION PLATFORM — CONFIG  (fill these in once)
   ========================================================= */
window.INV_CONFIG = {
  // Firebase web-app config (Project settings → Your apps → Web app)
  firebase: {
  apiKey: "AIzaSyC94YPBZNKKPIt22ociotCQbYnc2ZR6Lmw",
  authDomain: "ad-soft-technologies.firebaseapp.com",
  projectId: "ad-soft-technologies",
  storageBucket: "ad-soft-technologies.firebasestorage.app",
  messagingSenderId: "877722051605",
  appId: "1:877722051605:web:0264cd012532309e9f5a1c",
  measurementId: "G-F3ETJQGL5Q"
  },

  // Cloudinary — create an UNSIGNED upload preset (Settings → Upload → Upload presets)
  cloudinary: {
    cloudName: 'da4dneb1d',
    uploadPreset: 'ad-soft-invitation',
    folder: 'invitations',
  },

  // EmailJS (https://www.emailjs.com) - sends the invitation link to the creator's email
  emailjs: {
    serviceId: 'service_gsv4gjg',
    templateId: 'template_yev5gar',
    publicKey: 'r7zSVKUmSE0pTaX4I',
    // 2nd EmailJS template = the e-mail the OWNER gets for every guest reply.
    // EmailJS > Email Templates > open that template > copy its "Template ID" and paste it between the quotes, e.g. 'template_ab12cde'.
    // Leave '' and no reply e-mail is sent (replies are still saved under "View guest replies").
    rsvpTemplateId: 'template_6oh0v4h',
  },
  // Private collection where creator emails are stored (clients can write, never read)
  leadsCollection: 'invitationLeads',

  // Firestore collection used by this platform (kept separate from your existing data)
  collection: 'premiumInvitations',

  // AUTO: every folder in /templates/<id>/ that has a register.js shows up by itself (see templates.php).
  // This list is only the preferred ORDER (and the fallback if discovery fails). New folders need NOT be added here.
  // To hide one: add its id to hiddenTemplates, or put an empty file named .hidden inside its folder.
  hiddenTemplates: [],
  templates: [
    'royal-ivory',
    'olivas',
    'violet-butterfly',
    'wedding-European',
    'wedding-invitation',
    'aadhi-birthday',
    'chocolate-birthday-invitation',
    'engagement-invite-1',
    'engagement-invite-2',
    'engagement-invite-3',
    'babyshower-v2',
    'babyshower-invitation',
    'brahmin-wedding',
    'wedding-invitation-02',
    'sarath-aswani',
  ],

  // Public page that renders a saved invitation (relative to site root)
  viewerUrl: 'invitation',

  // Optional: site root if the pages are not served from the site root
  // siteRoot: '/',

  maxImageMB: 10,
  maxAudioMB: 12,
};
