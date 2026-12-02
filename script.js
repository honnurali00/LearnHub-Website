// ======================================
// LEARNHUB - SUPABASE + APPLICATION LOGIC
// ======================================

// Keep your existing Supabase project and publishable key.
const SUPABASE_URL = "https://musmxcjdpdcisqxqicbx.supabase.co";
const SUPABASE_KEY = "sb_publishable_nqx444R6MAB2YTwu9gIjKQ_HNPxvG3K";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let currentUser = null;

function getStudentName(user) {
    return user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Student";
}

function updateLoginButton() {
    const loginButton = document.querySelector(".login-btn");
    const welcomeUser = document.getElementById("welcomeUser");
    const dashboardGreeting = document.getElementById("dashboardGreeting");

    if (currentUser) {
        const name = getStudentName(currentUser);
        if (loginButton) {
            loginButton.textContent = "Logout";
            loginButton.onclick = logout;
        }
        if (welcomeUser) welcomeUser.textContent = "Hi, " + name + "!";
        if (dashboardGreeting) dashboardGreeting.textContent = "Welcome, " + name + "!";
    } else {
        if (loginButton) {
            loginButton.textContent = "Login";
            loginButton.onclick = showLogin;
        }
        if (welcomeUser) welcomeUser.textContent = "";
        if (dashboardGreeting) dashboardGreeting.textContent = "Welcome to LearnHub!";
    }
}

async function checkLogin() {
    const { data, error } = await supabaseClient.auth.getUser();
    if (error) console.error("Login status error:", error.message);
    currentUser = data?.user || null;
    updateLoginButton();

    if (currentUser) {
        await ensureProfile(currentUser);
        await loadEnrollments();
    } else {
        displayEnrollments([]);
    }
}

// Authentication modal
function showLogin() {
    const overlay = document.getElementById("authOverlay");
    overlay.classList.add("active");
    overlay.setAttribute("aria-hidden", "false");
    document.body.classList.add("auth-open");
    switchAuth("login");
    setTimeout(() => document.getElementById("loginEmail")?.focus(), 100);
}

function closeAuth() {
    const overlay = document.getElementById("authOverlay");
    overlay.classList.remove("active");
    overlay.setAttribute("aria-hidden", "true");
    document.body.classList.remove("auth-open");
}

function switchAuth(type) {
    const isLogin = type === "login";
    document.getElementById("loginForm").classList.toggle("hidden", !isLogin);
    document.getElementById("registerForm").classList.toggle("hidden", isLogin);
    document.getElementById("loginTab").classList.toggle("active", isLogin);
    document.getElementById("registerTab").classList.toggle("active", !isLogin);
    document.getElementById("loginTab").setAttribute("aria-selected", String(isLogin));
    document.getElementById("registerTab").setAttribute("aria-selected", String(!isLogin));
    clearAuthMessages();
    const title = document.getElementById("authTitle");
    if (title) title.textContent = isLogin ? "Sign in to LearnHub" : "Create your account";
}

function clearAuthMessages() {
    ["loginMessage", "registerMessage"].forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            element.textContent = "";
            element.className = "auth-message";
        }
    });
}

function togglePassword(inputId, button) {
    const input = document.getElementById(inputId);
    const showing = input.type === "password";
    input.type = showing ? "text" : "password";
    button.textContent = showing ? "Hide" : "Show";
    button.setAttribute("aria-label", showing ? "Hide password" : "Show password");
}

function showAuthMessage(elementId, message, type) {
    const element = document.getElementById(elementId);
    element.textContent = message;
    element.className = "auth-message " + type;
}

function setButtonLoading(button, loading, text) {
    button.disabled = loading;
    button.textContent = loading ? text : button.dataset.originalText;
}

// Create account
document.getElementById("registerForm").addEventListener("submit", async function (event) {
    event.preventDefault();

    const name = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    const submitButton = document.getElementById("registerSubmit");

    if (!name) {
        showAuthMessage("registerMessage", "Please enter your full name.", "error");
        return;
    }
    if (password.length < 6) {
        showAuthMessage("registerMessage", "Password must contain at least 6 characters.", "error");
        return;
    }
    if (password !== confirmPassword) {
        showAuthMessage("registerMessage", "Passwords do not match. Please check and try again.", "error");
        document.getElementById("confirmPassword").focus();
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Creating account...";

    try {
        const { data, error } = await supabaseClient.auth.signUp({
            email,
            password,
            options: { data: { full_name: name } }
        });
        if (error) throw error;

        if (data.session && data.user) {
            currentUser = data.user;
            await ensureProfile(currentUser);
            updateLoginButton();
            await loadEnrollments();
            showAuthMessage("registerMessage", "Account created successfully! Welcome, " + name + ".", "success");
            document.getElementById("registerForm").reset();
            setTimeout(closeAuth, 1600);
        } else {
            showAuthMessage(
                "registerMessage",
                "Account created! Please check your email and verify your address before logging in.",
                "success"
            );
            document.getElementById("registerForm").reset();
        }
    } catch (error) {
        showAuthMessage("registerMessage", error.message || "Unable to create account. Please try again.", "error");
    } finally {
        submitButton.disabled = false;
        submitButton.innerHTML = 'Create account <span>→</span>';
    }
});

// Ensure a profile exists. If your Supabase auth trigger already creates it,
// this check avoids inserting a duplicate row.
async function ensureProfile(user) {
    if (!user) return;

    const { data, error } = await supabaseClient
        .from("profiles")
        .select("id")
        .eq("id", user.id)
        .maybeSingle();

    if (error) {
        console.error("Profile check failed:", error.message);
        return;
    }

    if (!data) {
        const { error: insertError } = await supabaseClient
            .from("profiles")
            .insert({ id: user.id, full_name: getStudentName(user) });

        if (insertError) console.error("Profile creation failed:", insertError.message);
    }
}

// Login
document.getElementById("loginForm").addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const submitButton = document.getElementById("loginSubmit");

    submitButton.disabled = true;
    submitButton.textContent = "Logging in...";

    try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) throw error;

        currentUser = data.user;
        await ensureProfile(currentUser);
        updateLoginButton();
        await loadEnrollments();
        showAuthMessage("loginMessage", "Login successful! Welcome, " + getStudentName(currentUser) + ".", "success");
        document.getElementById("loginForm").reset();
        setTimeout(closeAuth, 1200);
    } catch (error) {
        showAuthMessage("loginMessage", error.message || "Login failed. Please check your details.", "error");
    } finally {
        submitButton.disabled = false;
        submitButton.innerHTML = 'Login <span>→</span>';
    }
});

// Logout
async function logout() {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
        alert("Logout failed: " + error.message);
        return;
    }
    currentUser = null;
    updateLoginButton();
    displayEnrollments([]);
    alert("You have logged out successfully!");
}

// Course enrollment
async function enroll(courseName) {
    if (!currentUser) {
        alert("Please login before enrolling in a course.");
        showLogin();
        return;
    }

    const { error } = await supabaseClient.from("enrollments").insert({
        student_id: currentUser.id,
        course_name: courseName
    });

    if (error) {
        if (error.code === "23505") {
            alert("You are already enrolled in this course!");
        } else {
            alert("Enrollment failed: " + error.message);
        }
        return;
    }

    alert("Successfully enrolled in " + courseName + "!");
    await loadEnrollments();
}

async function loadEnrollments() {
    if (!currentUser) {
        displayEnrollments([]);
        return;
    }

    const { data, error } = await supabaseClient
        .from("enrollments")
        .select("course_name, enrolled_at")
        .eq("student_id", currentUser.id)
        .order("enrolled_at", { ascending: false });

    if (error) {
        console.error("Unable to load enrollments:", error.message);
        return;
    }
    displayEnrollments(data || []);
}

function displayEnrollments(courses) {
    const list = document.getElementById("enrolledCourses");
    if (!list) return;

    list.innerHTML = "";
    if (!currentUser || courses.length === 0) {
        const item = document.createElement("li");
        item.textContent = currentUser ? "No courses enrolled yet." : "Please login to view your enrolled courses.";
        list.appendChild(item);
        return;
    }

    courses.forEach(course => {
        const item = document.createElement("li");
        item.textContent = "📚 " + course.course_name;
        list.appendChild(item);
    });
}

// Keep UI synchronized with Supabase authentication state.
supabaseClient.auth.onAuthStateChange((event, session) => {
    currentUser = session?.user || null;
    updateLoginButton();
    if (event === "SIGNED_OUT") displayEnrollments([]);
});

// Close modal by clicking outside or pressing Escape.
document.getElementById("authOverlay").addEventListener("click", function (event) {
    if (event.target === this) closeAuth();
});

document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeAuth();
});

// Start LearnHub.
checkLogin();
