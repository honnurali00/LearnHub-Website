
document.addEventListener("DOMContentLoaded", async () => {
    const enrolledHost = document.getElementById("enrolledCourses");
    const availableHost = document.getElementById("availableCourseList");
    const announcementHost = document.getElementById("studentAnnouncements");

    let currentUser = null;
    let enrollments = [];

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    function showError(host, message) {
        if (host) host.innerHTML = `<p class="form-message">${escapeHTML(message)}</p>`;
    }

    function courseSchedule(course) {
        if (!course.start_at || !course.end_at) {
            return `<p><strong>Schedule:</strong> Not announced yet</p>`;
        }

        const start = new Date(course.start_at);
        const end = new Date(course.end_at);

        return `
            <p><strong>Starts:</strong> ${escapeHTML(start.toLocaleString())}</p>
            <p><strong>Ends:</strong> ${escapeHTML(end.toLocaleString())}</p>
        `;
    }

    function courseStatus(course) {
        if (!course.start_at || !course.end_at) return "Schedule Pending";

        const now = new Date();
        const start = new Date(course.start_at);
        const end = new Date(course.end_at);

        if (now < start) return "Upcoming";
        if (now > end) return "Completed";
        return "Ongoing";
    }

    async function loadDashboard() {
        if (!window.db) throw new Error("Supabase connection unavailable.");

        const sessionResult = await db.auth.getUser();
        const user = sessionResult.data.user;

        if (sessionResult.error || !user) {
            location.replace("index.html");
            return;
        }

        const profile = await getMyProfile(user);

        if (String(profile.role).toLowerCase() !== "student") {
            location.replace(pageForRole(profile.role));
            return;
        }

        currentUser = user;
        document.getElementById("studentName").textContent =
            profile.full_name || user.email;

        await loadCourses();
        await loadAnnouncements();
    }

    async function loadCourses() {
        const [courseResult, enrollmentResult] = await Promise.all([
            db.from("courses").select("*").order("name"),
            db.from("enrollments").select("*").eq("student_id", currentUser.id)
        ]);

        if (courseResult.error) throw courseResult.error;
        if (enrollmentResult.error) throw enrollmentResult.error;

        const courses = courseResult.data || [];
        enrollments = enrollmentResult.data || [];

        document.getElementById("totalEnrolled").textContent = enrollments.length;

        const joinedNames = new Set(enrollments.map(item => item.course_name));

        const enrolledCourses = courses.filter(course =>
            joinedNames.has(course.name)
        );

        const upcoming = enrolledCourses.filter(course =>
            courseStatus(course) === "Upcoming"
        ).length;

        const completed = enrolledCourses.filter(course =>
            courseStatus(course) === "Completed"
        ).length;

        document.getElementById("upcomingCourses").textContent = upcoming;
        document.getElementById("completedCourses").textContent = completed;

        renderEnrolled(enrolledCourses);
        renderAvailable(courses.filter(course => !joinedNames.has(course.name)));
    }

    function renderEnrolled(courses) {
        if (!courses.length) {
            enrolledHost.innerHTML = `
                <div class="course-card">
                    <h3>No enrolled courses yet</h3>
                    <p>Explore the available courses below and start learning.</p>
                </div>
            `;
            return;
        }

        enrolledHost.innerHTML = courses.map(course => {
            const enrollment = enrollments.find(
                item => item.course_name === course.name
            );

            return `
                <article class="course-card">
                    <div class="course-icon">📚</div>
                    <span class="course-category">ENROLLED COURSE</span>
                    <h3>${escapeHTML(course.name)}</h3>
                    <p>${escapeHTML(course.description || "")}</p>

                    <p><strong>Enrollment date:</strong>
                    ${enrollment ? escapeHTML(new Date(enrollment.enrolled_at).toLocaleDateString()) : "—"}</p>

                    ${courseSchedule(course)}

                    <p><strong>Status:</strong> ${escapeHTML(courseStatus(course))}</p>
                    <p><strong>Fee:</strong> ₹${Number(enrollment?.course_price || 2000).toLocaleString("en-IN")}</p>
                </article>
            `;
        }).join("");
    }

    function renderAvailable(courses) {
        if (!courses.length) {
            availableHost.innerHTML = `
                <div class="course-card">
                    <h3>All courses enrolled!</h3>
                    <p>You have enrolled in every available course.</p>
                </div>
            `;
            return;
        }

        availableHost.innerHTML = courses.map(course => `
            <article class="course-card">
                <div class="course-icon">🎓</div>
                <span class="course-category">AVAILABLE COURSE</span>
                <h3>${escapeHTML(course.name)}</h3>
                <p>${escapeHTML(course.description || "")}</p>
                <p><strong>Duration:</strong> ${escapeHTML(course.duration || "Not specified")}</p>
                <p class="course-price">₹${Number(course.price || 2000).toLocaleString("en-IN")}</p>
                <button type="button" class="btn btn-primary btn-block enroll-btn"
                    data-course="${escapeHTML(course.name)}">
                    Enroll Now →
                </button>
            </article>
        `).join("");

        availableHost.querySelectorAll(".enroll-btn").forEach(button => {
            button.addEventListener("click", () => enrollCourse(button.dataset.course));
        });
    }

    async function enrollCourse(courseName) {
        if (!confirm(`Enroll in ${courseName} for ₹2,000?`)) return;

        try {
            const { error } = await db.from("enrollments").insert({
                student_id: currentUser.id,
                course_name: courseName,
                course_price: 2000
            });

            if (error) throw error;

            alert("Successfully enrolled!");
            await loadCourses();

        } catch (error) {
            alert("Enrollment failed: " + error.message);
        }
    }

    async function loadAnnouncements() {
        const { data, error } = await db
            .from("announcements")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            announcementHost.innerHTML = "<p>No announcements available.</p>";
            return;
        }

        if (!data || !data.length) {
            announcementHost.innerHTML = "<p>No announcements yet.</p>";
            return;
        }

        announcementHost.innerHTML = data.map(item => `
            <article class="announcement-item">
                <h3>${escapeHTML(item.course_name)}</h3>
                <p>${escapeHTML(item.message)}</p>
                <small>${escapeHTML(new Date(item.created_at).toLocaleString())}</small>
            </article>
        `).join("");
    }

    try {
        await loadDashboard();
    } catch (error) {
        console.error(error);
        showError(enrolledHost, error.message);
        showError(availableHost, error.message);
    }
});
