const { apiUrl } = require("./config");
const { getToken, clearSession } = require("./session");
let sequence = 0;
function headers(auth, mutation, json) {
    const header = json ? { "content-type": "application/json" } : {};
    const token = auth !== false ? getToken() : "";
    if (token)
        header.Authorization = "Bearer " + token;
    if (mutation)
        header["Idempotency-Key"] = Date.now().toString(36) + "." + (++sequence).toString(36) + "." + Math.random().toString(36).slice(2);
    return header;
}
function result(res, token) {
    var _a, _b;
    const body = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
    const status = res.statusCode;
    if (status >= 200 && status < 300 && body && Object.prototype.hasOwnProperty.call(body, "data"))
        return body.data;
    if (status === 401 && token && token === getToken())
        clearSession();
    const error = new Error(((_a = body === null || body === void 0 ? void 0 : body.error) === null || _a === void 0 ? void 0 : _a.message) || "请求失败（" + status + "）");
    error.status = status;
    error.code = (_b = body === null || body === void 0 ? void 0 : body.error) === null || _b === void 0 ? void 0 : _b.code;
    throw error;
}
function request({ path, method = "GET", data, auth = true, mutation = false }) {
    return new Promise((resolve, reject) => {
        const token = auth ? getToken() : "";
        wx.request({
            url: apiUrl(path), method, data, header: headers(auth, mutation, true), timeout: 15000,
            success(res) {
                try {
                    resolve(result(res, token));
                }
                catch (e) {
                    reject(e);
                }
            },
            fail(err) { reject(new Error((err === null || err === void 0 ? void 0 : err.errMsg) || "无法连接后端服务")); },
        });
    });
}
function get(path, data, auth) { return request({ path, data, auth }); }
function post(path, data, auth, mutation = true) { return request({ path, method: "POST", data, auth, mutation }); }
function upload(path, filePath) {
    return new Promise((resolve, reject) => {
        const token = getToken();
        wx.uploadFile({
            url: apiUrl(path), filePath, name: "file", header: headers(true, true, false), timeout: 30000,
            success(res) {
                try {
                    resolve(result(res, token));
                }
                catch (e) {
                    reject(e);
                }
            },
            fail(err) { reject(new Error((err === null || err === void 0 ? void 0 : err.errMsg) || "上传失败，请重试")); },
        });
    });
}
function download(path) {
    return new Promise((resolve) => {
        if (typeof wx.downloadFile !== "function" || !getToken()) {
            resolve("");
            return;
        }
        wx.downloadFile({ url: apiUrl(path), header: headers(true, false, false), timeout: 15000,
            success: (res) => resolve(res.statusCode === 200 ? res.tempFilePath : ""), fail: () => resolve("") });
    });
}
module.exports = { request, get, post, upload, download, USE_MOCK: false };
