import {
    initializeAppCheck,
    ReCaptchaEnterpriseProvider
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-check.js";
/* ==========================================
   BHUMIWANU
   Digital Land Information System of Wanurejo
   Firebase Configuration
========================================== */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Konfigurasi Firebase BHUMIWANU
const firebaseConfig = {
    apiKey: "AIzaSyA0FarmOhEojrM5k7lct6KIEgpCd33TEmA",
    authDomain: "sip-wanurejo-kelompok-4.firebaseapp.com",
    projectId: "sip-wanurejo-kelompok-4",
    storageBucket: "sip-wanurejo-kelompok-4.firebasestorage.app",
    messagingSenderId: "881112028276",
    appId: "1:881112028276:web:5e4b978dd371b74e24ad21"
};

// Inisialisasi Firebase
const app = initializeApp(firebaseConfig);
const appCheck = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider("6LfHcUAuAAAAAPqmeBiWz1LljJw_crPTvGW2k0sp"),
    isTokenAutoRefreshEnabled: true
});


// Firebase Authentication
const auth = getAuth(app);

// Cloud Firestore Database
const db = getFirestore(app);

// Export Firebase Services
export { app, auth, db };