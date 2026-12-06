/* ==================================================
   BHUMIWANU
   Digital Land Information System of Wanurejo
   Authentication & Firestore Role Management
================================================== */

import { auth, db } from "./firebase-config.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    updateProfile,
    sendPasswordResetEmail,
    setPersistence,
    browserSessionPersistence
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
    doc,
    getDocFromServer,
    setDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";


/* ==================================================
   1. KONFIGURASI ROLE
================================================== */

const ROLES = Object.freeze({
    SUPER_ADMIN: "super_admin",
    ADMIN: "admin",
    USER: "user",
    GUEST: "guest"
});

const ROLE_LABELS = Object.freeze({
    super_admin: "Super Admin",
    admin: "Admin",
    user: "User",
    guest: "Pengunjung"
});


/* ==================================================
   2. PROFIL PENGGUNA FIRESTORE
================================================== */

function profileError(code) {

    const error = new Error(code);
    error.code = code;

    return error;

}

async function getUserProfile(user = auth.currentUser) {

    if (!user) return null;

    const reference = doc(db, "users", user.uid);

    const snapshot = await getDocFromServer(reference);

    if (!snapshot.exists()) {
        return null;
    }

    return snapshot.data();

}


/* ==================================================
   3. PEMBUATAN PROFIL USER BARU
================================================== */

async function ensureUserProfile(user, name) {

    const existingProfile = await getUserProfile(user);

    // Jangan menimpa role akun yang sudah ada.
    if (existingProfile) {
        return existingProfile;
    }

    const profile = {

        name: name || user.displayName ||
              user.email.split("@")[0],

        email: user.email,

        role: ROLES.USER,

        active: true

    };

    await setDoc(
        doc(db, "users", user.uid),
        profile
    );

    return profile;

}


/* ==================================================
   4. MEMBACA ROLE DARI FIRESTORE
================================================== */

async function getUserRole(user = auth.currentUser) {

    if (!user) {
        return ROLES.GUEST;
    }

    const profile = await getUserProfile(user);

    if (!profile) {
        throw profileError("profile/not-found");
    }

    if (profile.active !== true) {
        throw profileError("profile/inactive");
    }

    if (profile.email !== user.email) {
        throw profileError("profile/email-mismatch");
    }

    const validRoles = [
        ROLES.SUPER_ADMIN,
        ROLES.ADMIN,
        ROLES.USER
    ];

    if (!validRoles.includes(profile.role)) {
        throw profileError("profile/invalid-role");
    }

    return profile.role;

}


/* ==================================================
   5. PEMERIKSAAN HAK AKSES
================================================== */

async function hasRole(allowedRoles) {

    try {

        const role = await getUserRole();

        return allowedRoles.includes(role);

    } catch (error) {

        console.error("Role verification:", error);

        return false;

    }

}


/* ==================================================
   6. PESAN INFORMASI
================================================== */

function showMessage(message, success = false) {

    const box = document.getElementById("message");

    if (!box) return;

    box.hidden = false;

    box.textContent = message;

    box.className = success
        ? "message success"
        : "message error";

}

function errorMessage(error) {

    const messages = {

        "auth/invalid-email":
            "Format email tidak valid.",

        "auth/missing-email":
            "Alamat email wajib diisi.",

        "auth/missing-password":
            "Kata sandi wajib diisi.",

        "auth/user-not-found":
            "Email atau kata sandi tidak sesuai.",

        "auth/wrong-password":
            "Email atau kata sandi tidak sesuai.",

        "auth/invalid-credential":
            "Email atau kata sandi tidak sesuai.",

        "auth/invalid-login-credentials":
            "Email atau kata sandi tidak sesuai.",

        "auth/email-already-in-use":
            "Registrasi tidak dapat diproses. Silakan masuk atau gunakan reset kata sandi.",

        "auth/password-does-not-meet-requirements": "Kata sandi belum memenuhi persyaratan keamanan.",

        "auth/weak-password":
            "Kata sandi minimal 12 karakter.",

        "auth/network-request-failed":
            "Koneksi internet bermasalah.",

        "auth/too-many-requests":
            "Terlalu banyak percobaan login.",

        "auth/operation-not-allowed":
            "Metode login belum diaktifkan.",

        "auth/unauthorized-domain":
            "Domain website belum diizinkan.",

        "auth/invalid-api-key":
            "Konfigurasi Firebase tidak valid.",

        "auth/user-disabled":
            "Akun telah dinonaktifkan.",

        "permission-denied":
            "Anda tidak memiliki izin untuk melakukan tindakan ini.",

        "unavailable":
            "Database tidak dapat diakses. Periksa koneksi.",

        "profile/not-found":
            "Profil pengguna belum tersedia.",

        "profile/inactive":
            "Akun Anda telah dinonaktifkan oleh pengelola.",

        "profile/email-mismatch":
            "Email profil tidak sesuai dengan akun.",

        "profile/invalid-role":
            "Role akun tidak valid. Hubungi pengelola."

    };

    console.warn("Authentication request failed.");

    return messages[error.code] ||
        "Terjadi kesalahan. Silakan coba kembali.";

}

function setButtonLoading(button, loading, text) {

    if (!button) return;

    button.disabled = loading;
    button.textContent = text;

}


/* ==================================================
   7. LOGIN PENGGUNA
================================================== */

const loginForm = document.getElementById("loginForm");

if (loginForm) {

    loginForm.addEventListener("submit", async (e) => {

        e.preventDefault();

        const email = document
            .getElementById("email").value.trim();

        const password = document
            .getElementById("password").value;

        const button = document
            .getElementById("loginButton");

        if (!email || !password) {

            showMessage("Email dan kata sandi wajib diisi.");

            return;

        }

        setButtonLoading(button, true, "Memproses...");

        try {

            await setPersistence(
                auth,
                browserSessionPersistence
            );

            const result =
                await signInWithEmailAndPassword(
                    auth,
                    email,
                    password
                );

            // Akun lama tanpa profil dibuat sebagai User.
            // Profil Super Admin yang sudah ada tidak ditimpa.
            await ensureUserProfile(result.user);

            const role = await getUserRole(result.user);

            showMessage(
                "Login berhasil sebagai " +
                ROLE_LABELS[role] +
                ". Mengalihkan ke beranda...",
                true
            );

            setTimeout(() => {

                window.location.href = "./index.html";

            }, 1000);

        } catch (error) {

            if (auth.currentUser) {

                try {
                    await signOut(auth);
                } catch (logoutError) {
                    console.error(logoutError);
                }

            }

            showMessage(errorMessage(error));

            setButtonLoading(button, false, "Masuk");

        }

    });

}


/* ==================================================
   8. REGISTRASI PENGGUNA
================================================== */

const registerForm =
    document.getElementById("registerForm");

if (registerForm) {

    registerForm.addEventListener("submit", async (e) => {

        e.preventDefault();

        const name = document
            .getElementById("name").value.trim();

        const email = document
            .getElementById("email").value.trim();

        const password = document
            .getElementById("password").value;

        const confirmPassword = document
            .getElementById("confirmPassword").value;

        const button = document
            .getElementById("registerButton");

        if (!name || !email) {

            showMessage("Nama dan email wajib diisi.");

            return;

        }

        if (password.length < 12) {

            showMessage("Kata sandi minimal 12 karakter.");

            return;

        }

        if (
            password.length > 4096 ||
            !/[A-Z]/.test(password) ||
            !/[a-z]/.test(password) ||
            !/[0-9]/.test(password) ||
            !/[^\p{L}\p{N}\s]/u.test(password)
        ) {
            showMessage(
                "Kata sandi wajib memuat huruf kapital, huruf kecil, angka, dan simbol."
            );
            return;
        }

        if (name.length > 100) {
            showMessage("Nama maksimal 100 karakter.");
            return;
        }

        if (password !== confirmPassword) {

            showMessage("Konfirmasi kata sandi tidak sesuai.");

            return;

        }

        setButtonLoading(
            button,
            true,
            "Mendaftarkan akun..."
        );

        let accountCreated = false;

        try {

            const result =
                await createUserWithEmailAndPassword(
                    auth,
                    email,
                    password
                );

            accountCreated = true;

            await updateProfile(result.user, {
                displayName: name
            });

            await ensureUserProfile(result.user, name);

            await signOut(auth);

            showMessage(
                "Registrasi berhasil sebagai User. Silakan login.",
                true
            );

            setTimeout(() => {

                window.location.href = "./login.html";

            }, 1200);

        } catch (error) {

            if (accountCreated) {

                console.error(error);

                try {
                    await signOut(auth);
                } catch (logoutError) {
                    console.error(logoutError);
                }

                showMessage(
                    "Akun sudah dibuat, tetapi profil belum selesai. Silakan masuk melalui halaman login."
                );

            } else {

                showMessage(errorMessage(error));

                setButtonLoading(
                    button,
                    false,
                    "Daftar Sekarang"
                );

            }

        }

    });

}


/* ==================================================
   9. RESET KATA SANDI
================================================== */

const resetButton =
    document.getElementById("resetPassword");

if (resetButton) {

    resetButton.addEventListener("click", async (e) => {

        e.preventDefault();

        const email = document
            .getElementById("email").value.trim();

        if (!email) {

            showMessage(
                "Masukkan alamat email terlebih dahulu."
            );

            return;

        }

        resetButton.disabled = true;

        const resetMessage =
            "Jika akun terdaftar, periksa email untuk mereset kata sandi.";

        try {

            await sendPasswordResetEmail(auth, email);

            showMessage(resetMessage, true);

        } catch (error) {

            if (error.code === "auth/user-not-found") {

                showMessage(resetMessage, true);

            } else {

                showMessage(errorMessage(error));

            }

        } finally {

            resetButton.disabled = false;

        }

    });

}


/* ==================================================
   10. VISIBILITAS PASSWORD
================================================== */

document
    .querySelectorAll("[data-toggle-password]")
    .forEach(button => {

        button.addEventListener("click", (e) => {

            e.preventDefault();

            const input = document.getElementById(
                button.dataset.togglePassword
            );

            if (!input) return;

            const hidden = input.type === "password";

            input.type = hidden
                ? "text"
                : "password";

            button.textContent = hidden
                ? "Sembunyikan"
                : "Lihat";

        });

    });


/* ==================================================
   11. ELEMEN ANTARMUKA
================================================== */

const loginLink =
    document.getElementById("loginLink");

const userName =
    document.getElementById("userName");

const userRole =
    document.getElementById("userRole");

const logoutButton =
    document.getElementById("logoutButton");

const guestSection =
    document.getElementById("guestSection");

const memberSection =
    document.getElementById("memberSection");

const welcomeName =
    document.getElementById("welcomeName");

const adminLink =
    document.getElementById("adminLink");

const superAdminLink =
    document.getElementById("superAdminLink");


/* ==================================================
   12. VISIBILITAS BERDASARKAN ROLE
================================================== */

function updateRoleVisibility(role) {

    if (adminLink) {

        adminLink.hidden = ![
            ROLES.ADMIN,
            ROLES.SUPER_ADMIN
        ].includes(role);

    }

    if (superAdminLink) {

        superAdminLink.hidden =
            role !== ROLES.SUPER_ADMIN;

    }

    document
        .querySelectorAll("[data-roles]")
        .forEach(element => {

            const allowedRoles =
                element.dataset.roles
                    .split(",")
                    .map(item => item.trim());

            element.hidden =
                !allowedRoles.includes(role);

        });

}


/* ==================================================
   13. MONITORING STATUS LOGIN
================================================== */

let authStateVersion = 0;

updateRoleVisibility(ROLES.GUEST);

onAuthStateChanged(auth, async (user) => {

    const version = ++authStateVersion;

    let role = ROLES.GUEST;

    let verified = false;

    let name = "";

    updateRoleVisibility(ROLES.GUEST);

    if (user) {

        try {

            role = await getUserRole(user);

            verified = true;

            name = user.displayName || user.email;

        } catch (error) {

            console.error(
                "Gagal membaca profil Firestore:",
                error
            );

            // Jika verifikasi gagal, jangan beri akses role.
            role = ROLES.GUEST;

            if (!loginForm && !registerForm) {

                showMessage(errorMessage(error));

            }

        }

    }

    if (version !== authStateVersion) return;

    if (loginLink) {

        loginLink.hidden = verified;

    }

    if (userName) {

        userName.hidden = !verified;

        userName.textContent = name;

    }

    if (userRole) {

        userRole.hidden = !verified;

        userRole.textContent = ROLE_LABELS[role];

    }

    if (logoutButton) {

        logoutButton.hidden = !user;

    }

    if (guestSection) {

        guestSection.hidden = verified;

    }

    if (memberSection) {

        memberSection.hidden = !verified;

    }

    if (welcomeName) {

        welcomeName.textContent = name;

    }

    updateRoleVisibility(role);

    document.dispatchEvent(

        new CustomEvent("bhumiwanu-auth-changed", {

            detail: {

                user: verified ? user : null,

                role: role

            }

        })

    );

});


/* ==================================================
   14. LOGOUT
================================================== */

if (logoutButton) {

    logoutButton.addEventListener("click", async (e) => {

        e.preventDefault();

        logoutButton.disabled = true;

        try {

            await signOut(auth);

            window.location.href = "./index.html";

        } catch (error) {

            alert(errorMessage(error));

            logoutButton.disabled = false;

        }

    });

}


/* ==================================================
   15. EXPORT FUNGSI
================================================== */

export {

    ROLES,

    ROLE_LABELS,

    getUserProfile,

    getUserRole,

    hasRole,

    showMessage,

    errorMessage

};

/* ==================================================
   END OF BHUMIWANU AUTHENTICATION
================================================== */