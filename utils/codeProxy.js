import {BASE, DERIVED, EDITOR, SYSTEM, USER} from '../core/manager.js';

/**
 * @description 輔助函數，遞歸創建 Proxy
 * @param {Object} obj - 要代理的對象
 * @returns {Object} - 創建的 Proxy 對象
 */
export const createProxy = (obj) => {
    return new Proxy(obj, {
        get(target, prop) {
            return target[prop];
        },
        set(target, prop, newValue) {
            target[prop] = newValue; // 直接修改原始的 props 對象
            return true;
        },
    });
}

export const createProxyWithUserSetting = (target, allowEmpty = false) => {
    return new Proxy({}, {
        get: (_, property) => {
            // console.log(`創建代理對象 ${target}`, property)
            // 最優先從用戶設置數據中獲取
            if (USER.getSettings()[target] && property in USER.getSettings()[target]) {
                // console.log(`變量 ${property} 已從用戶設置中獲取`)
                return USER.getSettings()[target][property];
            }
            // 嘗試從老版本的數據位置 USER.getExtensionSettings().muyoo_dataTable 中獲取
            if (USER.getExtensionSettings()[target] && property in USER.getExtensionSettings()[target]) {
                console.log(`變量 ${property} 未在用戶配置中找到, 已從老版本數據中獲取`)
                const value = USER.getExtensionSettings()[target][property];
                if (!USER.getSettings()[target]) {
                    USER.getSettings()[target] = {}; // 初始化，如果不存在
                }
                USER.getSettings()[target][property] = value;
                return value;
            }
            // 如果 USER.getExtensionSettings().muyoo_dataTable 中也不存在，則從 defaultSettings 中獲取
            if (USER.tableBaseDefaultSettings && property in USER.tableBaseDefaultSettings) {
                console.log(`變量 ${property} 未找到, 已從默認設置中獲取`)
                return USER.tableBaseDefaultSettings[property];
            }
            // 如果 defaultSettings 中也不存在，則檢查是否允許為空
            if (allowEmpty) {
                return undefined;
            }
            // 如果 defaultSettings 中也不存在，則報錯
            EDITOR.error(`變量 ${property} 未在默認設置中找到, 請檢查代碼`)
            return undefined;
        },
        set: (_, property, value) => {
            console.log(`設置變量 ${property} 為 ${value}`)
            if (!USER.getSettings()[target]) {
                USER.getSettings()[target] = {}; // 初始化，如果不存在
            }
            USER.getSettings()[target][property] = value;
            USER.saveSettings();
            return true;
        },
    })
}
