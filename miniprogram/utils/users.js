const session = require("./session");
const api = require("./api");
const { maskContact } = require("./contact-mask");
const { stamp } = require("./relay-data");
function checkPasswordStrength(password) { return password && password.length >= 8; }
function checkStudentNo(value) { return /^\d{10}$/.test(value); }
async function signIn(username, password, role) {
    const data = await api.post("/auth/login", { username, password, role }, false, false);
    const account = data.user;
    const user = { id: account.student_id, studentId: account.student_id, name: account.name, username: account.username,
        role, registeredAt: stamp(account.registered_at), status: account.account_status };
    session.setSession(user, data.access_token, data.expires_at);
    return { ok: true, user };
}
async function login({ studentNo, password }) {
    const username = studentNo.trim();
    try {
        try {
            return await signIn(username, password, "student");
        }
        catch (error) {
            if (error.code !== "INVALID_CREDENTIALS")
                throw error;
            return await signIn(username, password, "admin");
        }
    }
    catch (error) {
        return { ok: false, error: error.message };
    }
}
async function register(input) {
    const studentId = input.studentNo.trim();
    if (!checkStudentNo(studentId))
        return { ok: false, error: "学号应为 10 位数字，请检查后重试" };
    if (!checkPasswordStrength(input.password))
        return { ok: false, error: "密码至少 8 个字符" };
    try {
        await api.post("/auth/register", { student_id: studentId, name: input.name.trim(), contact: input.contact.trim(), password: input.password }, false, false);
        return await signIn(studentId, input.password, "student");
    }
    catch (error) {
        return { ok: false, error: error.message };
    }
}
function allProfiles() { return require("./store").readState().profiles; }
function currentUser() { var _a; return ((_a = session.getSession()) === null || _a === void 0 ? void 0 : _a.user) || null; }
function isAdmin(id) { const user = currentUser(); return (user === null || user === void 0 ? void 0 : user.id) === id && user.role === "admin"; }
function loggedIn() { return session.isLoggedIn(); }
function signOut() { session.logout(); }
function profileOf(id) {
    const user = currentUser();
    const row = allProfiles()[id];
    return (user === null || user === void 0 ? void 0 : user.id) === id ? Object.assign(Object.assign({}, user), row) : row;
}
function publicProfile(id) { const row = profileOf(id); return row ? { id: row.id, name: row.name, score: row.score, role: row.role } : null; }
function contactOf(id, taskId) {
    var _a, _b;
    if (taskId) {
        const value = require("./store").readState().contactValues[taskId];
        return (value === null || value === void 0 ? void 0 : value.student_id) === id ? value.contact : "";
    }
    return ((_a = currentUser()) === null || _a === void 0 ? void 0 : _a.id) === id ? ((_b = profileOf(id)) === null || _b === void 0 ? void 0 : _b.contact) || "" : "";
}
function maskedContact(id) { return maskContact(contactOf(id)); }
function updateContact(id, contact) {
    return require("./store").perform("update-contact:" + id, undefined, () => api.post("/me/contact", { contact }));
}
function setRole() { return { ok: false, error: "角色由服务端账号设置" }; }
module.exports = { checkPasswordStrength, checkStudentNo, allProfiles, register, login, isAdmin, setRole,
    signOut, currentUser, loggedIn, profileOf, publicProfile, contactOf, maskedContact, updateContact };
