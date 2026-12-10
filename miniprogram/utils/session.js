const storage = require("./storage");
const KEY = "server-session";
function getSession() {
    const session = storage.get(KEY, null);
    return (session === null || session === void 0 ? void 0 : session.token) && Date.parse(session.expiresAt) > Date.now() ? session : null;
}
function getToken() { var _a; return ((_a = getSession()) === null || _a === void 0 ? void 0 : _a.token) || ""; }
function isLoggedIn() { return !!getSession(); }
function setSession(user, token, expiresAt) { storage.set(KEY, { user, token, expiresAt }); }
function clearSession() { storage.remove(KEY); }
function logout() {
    const token = getToken();
    clearSession();
    if (token) {
        // Send logout with the captured token even after clearing the local session.
        const { apiUrl } = require("./config");
        try {
            wx.request({ url: apiUrl("/auth/logout"), method: "POST", header: { Authorization: "Bearer " + token } });
        }
        catch ( /* already signed out locally */_a) { /* already signed out locally */ }
    }
}
async function wxLogin() {
    return { ok: false, error: "当前小程序请使用已有账号和密码登录" };
}
module.exports = { getSession, getToken, isLoggedIn, setSession, clearSession, logout, wxLogin };
