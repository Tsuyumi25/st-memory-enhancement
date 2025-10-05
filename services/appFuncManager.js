import { saveSettingsDebounced, saveSettings, getSlideToggleOptions, generateRaw, saveChat, eventSource, event_types, getRequestHeaders } from '/script.js';
import { DOMPurify, Bowser, slideToggle } from '/lib.js';
import { extension_settings, getContext, renderExtensionTemplateAsync } from '/scripts/extensions.js';
import { POPUP_TYPE, Popup, callGenericPopup } from '/scripts/popup.js';
import { power_user, applyPowerUserSettings, getContextSettings, loadPowerUserSettings } from "/scripts/power-user.js";
import { LoadLocal, SaveLocal, LoadLocalBool } from '/scripts/f-localStorage.js';
import { getCurrentLocale } from '/scripts/i18n.js';



/**
 * appManager 對象，用於集中管理和暴露常用的應用程序功能和庫。
 * 方便在應用程序的不同模塊中統一訪問和使用這些功能。
 */
const applicationFunctionManager = {
    // script.js 模塊
    saveSettingsDebounced,
    saveSettings,
    getSlideToggleOptions,
    generateRaw,
    saveChat,
    eventSource,
    event_types,
    getRequestHeaders,

    // lib.js 模塊
    DOMPurify,
    Bowser,
    slideToggle,

    // scripts/extensions.js 模塊
    extension_settings,
    getContext,
    renderExtensionTemplateAsync,

    // scripts/popup.js 模塊
    POPUP_TYPE,
    Popup,
    callGenericPopup,

    // scripts/power-user.js 模塊
    power_user,
    applyPowerUserSettings,
    getContextSettings,
    loadPowerUserSettings,

    // scripts/f-localStorage.js 模塊
    LoadLocal,
    SaveLocal,
    LoadLocalBool,

    // scripts/i18n.js 模塊
    getCurrentLocale,

    // 初始化時為 null
    doNavbarIconClick: null,

    // 初始化方法
    async init() {
        try {
            const { doNavbarIconClick } = await import('/script.js');
            this.doNavbarIconClick = doNavbarIconClick || null;
        } catch (error) {
            console.warn('無法導入 doNavbarIconClick:', error);
            this.doNavbarIconClick = () => {
                console.warn('doNavbarIconClick 不可用');
            };
        }
    }
};

// 導出前初始化
applicationFunctionManager.init();

export default applicationFunctionManager;
