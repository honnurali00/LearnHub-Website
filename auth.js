
/* =====================================
   LEARNHUB - AUTHENTICATION FUNCTIONS
===================================== */

// Get logged-in user's profile
async function getMyProfile(user) {
    if (!window.db || !user) {
        throw new Error("User is not logged in.");
    }

    const { data, error } = await window.db
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

    if (error) {
        throw error;
    }

    if (!data) {
        throw new Error(
            "Profile not found. Please ask the administrator to create your profile."
        );
    }

    return data;
}

// Select dashboard based on role
function pageForRole(role) {
    const pages = {
        student: "student.html",
        mentor: "mentor.html",
        admin: "admin.html"
    };

    return pages[String(role).toLowerCase()] || "index.html";
}

// Check login and role
async function requireRole(allowedRoles) {
    if (!window.db) {
        window.location.replace("index.html");
        throw new Error("Supabase connection unavailable.");
    }

    const {
        data: { user },
        error
    } = await window.db.auth.getUser();

    if (error || !user) {
        window.location.replace("index.html");
        throw new Error("Please log in first.");
    }

    const profile = await getMyProfile(user);
    const role = String(profile.role).toLowerCase();

    if (!allowedRoles.map(r => r.toLowerCase()).includes(role)) {
        window.location.replace(pageForRole(role));
        throw new Error("You are not authorized to access this page.");
    }

    return { user, profile };
}

// Logout
async function logout() {
    if (!window.db) return;

    const { error } = await window.db.auth.signOut();

    if (error) {
        alert("Logout failed: " + error.message);
        return;
    }

    window.location.replace("index.html");
}

// Make functions available to HTML and other scripts
window.getMyProfile = getMyProfile;
window.pageForRole = pageForRole;
window.requireRole = requireRole;
window.logout = logout;
