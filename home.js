
document.addEventListener("DOMContentLoaded", () => {
    const modal = document.getElementById("authModal");
    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");

    if (!modal || !loginForm || !registerForm) {
        console.error("Login HTML elements not found.");
        return;
    }

    // -----------------------------
    // MODAL FUNCTIONS
    // -----------------------------

    function openModal(role = "student") {
        document.getElementById("loginRole").value = role;

        modal.classList.add("show");
        modal.setAttribute("aria-hidden", "false");
        document.body.classList.add("modal-open");

        switchForm("login");
    }

    function closeModal() {
        modal.classList.remove("show");
        modal.setAttribute("aria-hidden", "true");
        document.body.classList.remove("modal-open");
    }

    function switchForm(type) {
        const isLogin = type === "login";

        loginForm.classList.toggle("hidden", !isLogin);
        registerForm.classList.toggle("hidden", isLogin);

        document.getElementById("loginTab").classList.toggle("active", isLogin);
        document.getElementById("registerTab").classList.toggle("active", !isLogin);
    }

    function showMessage(id, message, type = "error") {
        const element = document.getElementById(id);

        if (!element) return;

        element.textContent = message;
        element.className = "form-message " + type;
    }

    // -----------------------------
    // OPEN LOGIN BUTTONS
    // -----------------------------

    document.getElementById("openLogin")?.addEventListener("click", () => {
        openModal("student");
    });

    document.querySelectorAll(".role-login").forEach(button => {
        button.addEventListener("click", () => {
            openModal(button.dataset.role);
        });
    });

    // -----------------------------
    // CLOSE MODAL
    // -----------------------------

    document.getElementById("closeModal")?.addEventListener("click", closeModal);

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeModal();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeModal();
        }
    });

    // -----------------------------
    // SWITCH LOGIN / REGISTER
    // -----------------------------

    document.getElementById("loginTab")?.addEventListener("click", () => {
        switchForm("login");
    });

    document.getElementById("registerTab")?.addEventListener("click", () => {
        switchForm("register");
    });

    document.getElementById("showRegister")?.addEventListener("click", event => {
        event.preventDefault();
        switchForm("register");
    });

    document.getElementById("showLogin")?.addEventListener("click", event => {
        event.preventDefault();
        switchForm("login");
    });

    // -----------------------------
    // SHOW / HIDE PASSWORD
    // -----------------------------

    document.querySelectorAll(".password-toggle").forEach(button => {
        button.addEventListener("click", () => {
            const input = document.getElementById(button.dataset.target);

            if (!input) return;

            input.type = input.type === "password" ? "text" : "password";

            button.textContent =
                input.type === "password" ? "Show" : "Hide";
        });
    });

    // -----------------------------
    // DISPLAY HOME COURSES
    // -----------------------------

    function renderHomeCourses() {
        const host = document.getElementById("homeCourses");

        if (!host || typeof COURSE_LIST === "undefined") return;

        host.innerHTML = COURSE_LIST.map(course => `
            <article class="course-card">
                <div class="course-icon">${course.icon}</div>

                <span class="course-category">
                    ${course.category}
                </span>

                <h3>${course.name}</h3>

                <p>${course.description}</p>

                <span class="course-duration">
                    ${course.duration}
                </span>

                <div class="course-price">
                    ₹${COURSE_PRICE.toLocaleString("en-IN")}
                </div>

                <button type="button"
                    class="btn btn-dark btn-block home-enroll">
                    Login to enroll →
                </button>
            </article>
        `).join("");

        host.querySelectorAll(".home-enroll").forEach(button => {
            button.addEventListener("click", () => {
                openModal("student");
            });
        });
    }

    renderHomeCourses();

    // -----------------------------
    // LOGIN
    // -----------------------------

    loginForm.addEventListener("submit", async event => {
        event.preventDefault();

        const button = document.getElementById("loginSubmit");

        button.disabled = true;
        button.textContent = "Signing in...";

        try {
            if (typeof db === "undefined" || !db) {
                throw new Error(
                    "Supabase connection unavailable. Check supabase.js."
                );
            }

            const email = document.getElementById("loginEmail").value.trim();
            const password = document.getElementById("loginPassword").value;
            const selectedRole = document.getElementById("loginRole").value;

            const { data, error } = await db.auth.signInWithPassword({
                email,
                password
            });

            if (error) throw error;

            const profile = await getMyProfile(data.user);

            if (!profile || !profile.role) {
                await db.auth.signOut();

                throw new Error(
                    "Your account profile was not found. Contact the administrator."
                );
            }

            if (profile.role !== selectedRole) {
                await db.auth.signOut();

                throw new Error(
                    "This account is registered as " +
                    profile.role +
                    ". Please select the correct login."
                );
            }

            window.location.href = pageForRole(profile.role);

        } catch (error) {
            showMessage("loginMessage", error.message);
        } finally {
            button.disabled = false;
            button.textContent = "Login →";
        }
    });

    // -----------------------------
    // STUDENT REGISTRATION
    // -----------------------------

    registerForm.addEventListener("submit", async event => {
        event.preventDefault();

        const name = document.getElementById("registerName").value.trim();
        const email = document.getElementById("registerEmail").value.trim();
        const password = document.getElementById("registerPassword").value;
        const confirm = document.getElementById("confirmPassword").value;

        const button = document.getElementById("registerSubmit");

        if (!name) {
            return showMessage(
                "registerMessage",
                "Please enter your full name."
            );
        }

        if (password.length < 6) {
            return showMessage(
                "registerMessage",
                "Password must contain at least 6 characters."
            );
        }

        if (password !== confirm) {
            return showMessage(
                "registerMessage",
                "Passwords do not match."
            );
        }

        button.disabled = true;
        button.textContent = "Creating account...";

        try {
            if (typeof db === "undefined" || !db) {
                throw new Error("Supabase connection unavailable.");
            }

            const { data, error } = await db.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        full_name: name
                    }
                }
            });

            if (error) throw error;

            // The Supabase database trigger creates the Student profile.
            // Do NOT insert or upsert into profiles from this browser code.

            if (data.session && data.user) {
                showMessage(
                    "registerMessage",
                    "Account created successfully! Opening your dashboard...",
                    "success"
                );

                window.location.href = "student.html";
            } else {
                showMessage(
                    "registerMessage",
                    "Account created! Please verify your email, then log in.",
                    "success"
                );

                registerForm.reset();
            }

        } catch (error) {
            showMessage("registerMessage", error.message);
        } finally {
            button.disabled = false;
            button.textContent = "Create account →";
        }
    });

    // -----------------------------
    // AUTO OPEN LOGIN
    // -----------------------------

    if (new URLSearchParams(location.search).get("login") === "1") {
        openModal("student");
    }
});
