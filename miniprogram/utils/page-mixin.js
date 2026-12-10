/**
 * 页面混入（Page Behavior）
 * ------------------------------------------------------------
 * 统一给所有页面提供导航栏让位能力：
 *   · nav —— 导航栏尺寸（状态栏高度 / 胶囊按钮 / 导航条高度）
 *   · refreshNav() —— 重新计算（转屏、切换机型时调用）
 *
 * 用法：
 *   在页面 js 顶部引入本模块，取出 applyNav，
 *   然后在 onLoad / onShow 里调用 applyNav(this)。
 */
const navBar = require("./nav-bar");
/**
 * 让当前 tabBar 的选中态与当前页面保持一致。
 *
 * 自定义 tabBar 的组件实例在 wx.switchTab 时是复用的，
 * 不会重新 attached —— 只靠组件自己的 attached 同步，
 * 从别的页面用代码跳过来时图标颜色就会停留在旧页面。
 * 这里由每个 tab 页在 onShow 里主动对齐一次，
 * 保证「点哪个按钮，亮的就是哪个」。
 *
 * @param {object} page 页面实例
 */
function syncTabBar(page) {
    try {
        const tabBar = page.getTabBar && page.getTabBar();
        if (tabBar && typeof tabBar.syncSelected === "function") {
            tabBar.syncSelected();
        }
    }
    catch (e) {
        /* 非 tab 页没有 tabBar，忽略 */
    }
}
/**
 * 把导航栏尺寸写进页面 data。
 * @param {object} page 页面实例
 */
function applyNav(page) {
    const nav = navBar.metrics();
    page.setData({
        nav: nav,
        /* 常用别名，模板里直接用更顺手 */
        statusBarHeight: nav.statusBarHeight,
        navContentHeight: nav.navContentHeight,
        navTotalHeight: nav.navTotalHeight,
        capsuleWidth: nav.capsuleWidth,
        capsuleRight: nav.capsuleRight,
    });
    return nav;
}
const navMixin = {
    onLoad() {
        applyNav(this);
    },
    onShow() {
        /* 尺寸可能随转屏变化，重算一次 */
        applyNav(this);
    },
};
async function refreshData(taskId) {
    try {
        return await require("./store").refresh(taskId);
    }
    catch (error) {
        wx.showToast({ title: error.message || "无法连接后端服务", icon: "none" });
    }
}
module.exports = {
    refreshData,
    applyNav,
    syncTabBar,
    navMixin,
};
