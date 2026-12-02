
document.addEventListener("DOMContentLoaded", async () => {
    let currentUser = null;
    let allEnrollments = [];

    const courseHost = document.getElementById("mentorCourses");
    const studentTable = document.getElementById("mentorStudentTable");

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    async function loadDashboard() {
        if (!window.db) throw new Error("Supabase connection unavailable.");

        const { data: { user }, error } = await db.auth.getUser();

        if (error || !user) {
            location.replace("index.html");
            return;
        }

        const profile = await getMyProfile(user);

        if (String(profile.role).toLowerCase() !== "mentor") {
            location.replace(pageForRole(profile.role));
            return;
        }

        currentUser = user;

        document.getElementById("mentorName").textContent =
            profile.full_name || user.email;

        await loadCourses();
        await loadStudents();
        await loadAnnouncements();
    }

    async function loadCourses() {
        const { data, error } = await db
            .from("courses")
            .select("*")
            .order("name");

        if (error) throw error;

        const courses = data || [];

        document.getElementById("mentorCourseCount").textContent = courses.length;

        courseHost.innerHTML = courses.map(course => `
            <article class="course-card">
                <span class="course-category">COURSE MANAGEMENT</span>
                <h3>${escapeHTML(course.name)}</h3>
                <p>${escapeHTML(course.description || "")}</p>

                <form class="schedule-form" data-course="${escapeHTML(course.id)}">
                    <label>Course Start Date & Time</label>
                    <input type="datetime-local" name="start_at"
                        value="${course.start_at ? escapeHTML(toLocalInput(course.start_at)) : ""}"
                        required>

                    <label>Course End Date & Time</label>
                    <input type="datetime-local" name="end_at"
                        value="${course.end_at ? escapeHTML(toLocalInput(course.end_at)) : ""}"
                        required>

                    <button type="submit" class="btn btn-primary btn-block">
                        Save Schedule
                    </button>

                    <p class="form-message"></p>
                </form>
            </article>
        `).join("");

        courseHost.querySelectorAll(".schedule-form").forEach(form => {
            form.addEventListener("submit", saveSchedule);
        });
    }

    function toLocalInput(value) {
        const date = new Date(value);
        const offset = date.getTimezoneOffset() * 60000;
        return new Date(date.getTime() - offset).toISOString().slice(0, 16);
    }

    async function saveSchedule(event) {
        event.preventDefault();

        const form = event.currentTarget;
        const courseId = form.dataset.course;
        const startValue = form.elements.start_at.value;
        const endValue = form.elements.end_at.value;
        const message = form.querySelector(".form-message");

        const start = new Date(startValue);
        const end = new Date(endValue);

        if (end <= start) {
            message.textContent = "End date must be after start date.";
            return;
        }

        const button = form.querySelector("button");
        button.disabled = true;
        button.textContent = "Saving...";

        try {
            const { error } = await db
                .from("courses")
                .update({
                    start_at: start.toISOString(),
                    end_at: end.toISOString()
                })
                .eq("id", courseId);

            if (error) throw error;

            message.textContent = "Schedule updated successfully!";
            message.className = "form-message success";

        } catch (error) {
            message.textContent = error.message;
            message.className = "form-message";
        } finally {
            button.disabled = false;
            button.textContent = "Save Schedule";
        }
    }

    async function loadStudents() {
        const { data: enrollments, error } = await db
            .from("enrollments")
            .select("*")
            .order("enrolled_at", { ascending: false });

        if (error) throw error;

        allEnrollments = enrollments || [];

        const studentIds = [...new Set(allEnrollments.map(item => item.student_id))];

        let profiles = [];

        if (studentIds.length) {
            const { data, error: profileError } = await db
                .from("profiles")
                .select("id, full_name, email")
                .in("id", studentIds);

            if (profileError) throw profileError;
            profiles = data || [];
        }

        const profileMap = Object.fromEntries(
            profiles.map(profile => [profile.id, profile])
        );

        allEnrollments = allEnrollments.map(item => ({
            ...item,
            student: profileMap[item.student_id] || {}
        }));

        document.getElementById("mentorStudentCount").textContent =
            allEnrollments.length;

        renderStudents();
    }

    function renderStudents() {
        const search = document.getElementById("studentSearch").value.toLowerCase();
        const course = document.getElementById("courseFilter").value;

        const filtered = allEnrollments.filter(item => {
            const student = item.student || {};

            const matchesSearch =
                (student.full_name || "").toLowerCase().includes(search) ||
                (student.email || "").toLowerCase().includes(search);

            const matchesCourse = !course || item.course_name === course;

            return matchesSearch && matchesCourse;
        });

        if (!filtered.length) {
            studentTable.innerHTML = `
                <tr><td colspan="5">No matching students found.</td></tr>
            `;
            return;
        }

        studentTable.innerHTML = filtered.map(item => `
            <tr>
                <td>${escapeHTML(item.student.full_name || "Student")}</td>
                <td>${escapeHTML(item.student.email || "—")}</td>
                <td>${escapeHTML(item.course_name)}</td>
                <td>${escapeHTML(new Date(item.enrolled_at).toLocaleDateString())}</td>
                <td>₹${Number(item.course_price || 0).toLocaleString("en-IN")}</td>
            </tr>
        `).join("");
    }

    document.getElementById("studentSearch")
        .addEventListener("input", renderStudents);

    document.getElementById("courseFilter")
        .addEventListener("change", renderStudents);

    async function loadAnnouncements() {
        const { count, error } = await db
            .from("announcements")
            .select("*", { count: "exact", head: true });

        if (error) throw error;

        document.getElementById("mentorAnnouncementCount").textContent = count || 0;
    }

    document.getElementById("announcementForm").addEventListener("submit", async event => {
        event.preventDefault();

        const form = event.currentTarget;
        const message = document.getElementById("announcementMessage");
        const button = form.querySelector("button");

        button.disabled = true;
        button.textContent = "Publishing...";

        try {
            const courseName = document.getElementById("announcementCourse").value;
            const announcement = document.getElementById("announcementText").value.trim();

            const { error } = await db.from("announcements").insert({
                course_name: courseName,
                message: announcement,
                mentor_id: currentUser.id
            });

            if (error) throw error;

            message.textContent = "Announcement published!";
            message.className = "form-message success";

            form.reset();
            await loadAnnouncements();

        } catch (error) {
            message.textContent = error.message;
            message.className = "form-message";
        } finally {
            button.disabled = false;
            button.textContent = "Publish Announcement →";
        }
    });

    try {
        await loadDashboard();
    } catch (error) {
        console.error(error);
        courseHost.innerHTML =
            `<p class="form-message">${escapeHTML(error.message)}</p>`;
    }
});
