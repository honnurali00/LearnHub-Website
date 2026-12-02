
document.addEventListener("DOMContentLoaded", async () => {
    let accounts = [];
    let enrollments = [];

    const accountTable = document.getElementById("adminAccountTable");
    const enrollmentTable = document.getElementById("adminEnrollmentTable");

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

        if (String(profile.role).toLowerCase() !== "admin") {
            location.replace(pageForRole(profile.role));
            return;
        }

        document.getElementById("adminName").textContent =
            profile.full_name || user.email;

        await Promise.all([
            loadAccounts(),
            loadEnrollments()
        ]);
    }

    async function loadAccounts() {
        const { data, error } = await db
            .from("profiles")
            .select("id, full_name, email, role")
            .order("full_name");

        if (error) throw error;

        accounts = data || [];

        const students = accounts.filter(a => a.role === "student").length;
        const mentors = accounts.filter(a => a.role === "mentor").length;
        const admins = accounts.filter(a => a.role === "admin").length;

        document.getElementById("totalAccounts").textContent = accounts.length;
        document.getElementById("totalStudents").textContent = students;
        document.getElementById("totalMentors").textContent = mentors;
        document.getElementById("totalAdmins").textContent = admins;

        renderAccounts();
    }

    function renderAccounts() {
        const search = document.getElementById("accountSearch").value.toLowerCase();
        const role = document.getElementById("roleFilter").value;

        const filtered = accounts.filter(account => {
            const matchesSearch =
                (account.full_name || "").toLowerCase().includes(search) ||
                (account.email || "").toLowerCase().includes(search);

            const matchesRole = !role || account.role === role;

            return matchesSearch && matchesRole;
        });

        if (!filtered.length) {
            accountTable.innerHTML = `
                <tr><td colspan="4">No matching accounts found.</td></tr>
            `;
            return;
        }

        accountTable.innerHTML = filtered.map(account => `
            <tr>
                <td>${escapeHTML(account.full_name || "—")}</td>
                <td>${escapeHTML(account.email || "—")}</td>
                <td>${escapeHTML(account.role)}</td>
                <td>${escapeHTML(account.id)}</td>
            </tr>
        `).join("");
    }

    async function loadEnrollments() {
        const { data, error } = await db
            .from("enrollments")
            .select("*")
            .order("enrolled_at", { ascending: false });

        if (error) throw error;

        enrollments = data || [];

        const studentIds = [...new Set(enrollments.map(item => item.student_id))];

        let profiles = [];

        if (studentIds.length) {
            const { data: profileData, error: profileError } = await db
                .from("profiles")
                .select("id, full_name, email")
                .in("id", studentIds);

            if (profileError) throw profileError;
            profiles = profileData || [];
        }

        const profileMap = Object.fromEntries(
            profiles.map(profile => [profile.id, profile])
        );

        enrollments = enrollments.map(item => ({
            ...item,
            student: profileMap[item.student_id] || {}
        }));

        document.getElementById("totalEnrollments").textContent =
            enrollments.length;

        const totalRevenue = enrollments.reduce(
            (sum, item) => sum + Number(item.course_price || 0),
            0
        );

        document.getElementById("totalRevenue").textContent =
            "₹" + totalRevenue.toLocaleString("en-IN");

        renderEnrollments();
        renderCourseStats();
    }

    function renderEnrollments() {
        const search = document.getElementById("enrollmentSearch").value.toLowerCase();

        const filtered = enrollments.filter(item => {
            const student = item.student || {};

            return (
                (student.full_name || "").toLowerCase().includes(search) ||
                (student.email || "").toLowerCase().includes(search) ||
                (item.course_name || "").toLowerCase().includes(search)
            );
        });

        if (!filtered.length) {
            enrollmentTable.innerHTML = `
                <tr><td colspan="5">No enrollment records found.</td></tr>
            `;
            return;
        }

        enrollmentTable.innerHTML = filtered.map(item => `
            <tr>
                <td>${escapeHTML(item.student.full_name || "Student")}</td>
                <td>${escapeHTML(item.student.email || "—")}</td>
                <td>${escapeHTML(item.course_name)}</td>
                <td>${escapeHTML(new Date(item.enrolled_at).toLocaleDateString())}</td>
                <td>₹${Number(item.course_price || 0).toLocaleString("en-IN")}</td>
            </tr>
        `).join("");
    }

    function renderCourseStats() {
        const host = document.getElementById("adminCourseStats");

        const courses = [
            "HTML and CSS",
            "Python Programming",
            "Java Programming"
        ];

        host.innerHTML = courses.map(course => {
            const count = enrollments.filter(
                item => item.course_name === course
            ).length;

            const revenue = enrollments
                .filter(item => item.course_name === course)
                .reduce((sum, item) => sum + Number(item.course_price || 0), 0);

            return `
                <article class="stat-card">
                    <div class="stat-icon">📘</div>
                    <h3>${escapeHTML(course)}</h3>
                    <p>Students enrolled</p>
                    <h2>${count}</h2>
                    <p>Recorded fees: ₹${revenue.toLocaleString("en-IN")}</p>
                </article>
            `;
        }).join("");
    }

    document.getElementById("accountSearch")
        .addEventListener("input", renderAccounts);

    document.getElementById("roleFilter")
        .addEventListener("change", renderAccounts);

    document.getElementById("enrollmentSearch")
        .addEventListener("input", renderEnrollments);

    try {
        await loadDashboard();
    } catch (error) {
        console.error(error);

        accountTable.innerHTML = `
            <tr><td colspan="4">${escapeHTML(error.message)}</td></tr>
        `;

        enrollmentTable.innerHTML = `
            <tr><td colspan="5">${escapeHTML(error.message)}</td></tr>
        `;
    }
});
