import applicationFunctionManager from "./appFuncManager.js";

let _lang = undefined;
let _translations = undefined;

/**
 * 異步獲取翻譯文件
 * @param {string} locale - 語言標識符 (e.g., 'en', 'zh-cn')
 * @returns {Promise<Object>} - 翻譯對象
 */
async function fetchTranslations(locale) {
    try {
        const response = await fetch(`/scripts/extensions/third-party/st-memory-enhancement/assets/locales/${locale}.json`);
        if (!response.ok) {
            console.warn(`Could not load translations for ${locale}, falling back to zh-cn`);
            // Fallback to Chinese if requested locale is not available
            if (locale !== 'zh-cn') {
                return await fetchTranslations('zh-cn');
            }
            return {};
        }
        return await response.json();
    } catch (error) {
        console.error('Error loading translations:', error);
        return {};
    }
}

async function getTranslationsConfig() {
    if (_lang === undefined) {
        _lang = applicationFunctionManager.getCurrentLocale();
    }
    if (_lang === undefined) {
        _lang = 'zh-cn';
        return { translations: {}, lang: _lang };
    }
    if (_translations === undefined) {
        _translations = await fetchTranslations(_lang)
    }
    return { translations: _translations, lang: _lang };
}

/**
 * 將翻譯應用到 DOM 元素
 * @param {Object} translations - 翻譯對象
 */
function applyTranslations(translations) {
    console.log("Applying translations", translations);
    // 遍歷所有具有 data-i18n 屬性的元素
    document.querySelectorAll('[data-i18n]').forEach(element => {
        const key = element.getAttribute('data-i18n');
        if (translations[key]) {
            // 如果元素有 title 屬性，則翻譯 title 屬性
            if (element.hasAttribute('title')) {
                element.setAttribute('title', translations[key]);
            } else {
                // 否則翻譯元素的文本內容
                element.textContent = translations[key];
            }
        }
    });

    // 通過 CSS 選擇器翻譯其他元素
    translateElementsBySelector(translations, '#table_clear_up a', "Reorganize tables now");
    translateElementsBySelector(translations, '#dataTable_to_chat_button a', "Edit style of tables rendered in conversation");
}

/**
 * 使用 CSS 選擇器翻譯元素
 * @param {Object} translations - 翻譯對象
 * @param {string} selector - CSS 選擇器
 * @param {string} key - 翻譯鍵
 */
function translateElementsBySelector(translations, selector, key) {
    if (translations[key]) {
        const elements = document.querySelectorAll(selector);
        elements.forEach(element => {
            element.textContent = translations[key];
        });
    }
}

/**
 * 對指定範圍的對象進行翻譯
 * @param targetScope
 * @param source
 * @returns {Promise<*|Object|Array|string>}
 */
export async function translating(targetScope, source) {
    let { translations, lang } = await getTranslationsConfig();
    if (lang === 'zh-cn') {
        return source;
    }

    translations = translations[targetScope];
    /**
     * 遞歸翻譯對象中的所有字符串
     * @param {Object|Array|string} obj - 需要翻譯的對象或值
     * @returns {Object|Array|string} - 翻譯後的對象或值
     */
    function translateRecursively(obj) {
        // 如果是字符串，嘗試翻譯
        if (typeof obj === 'string') {
            return translations[obj] || obj;
        }

        // 如果是數組，遍歷數組元素並遞歸翻譯
        if (Array.isArray(obj)) {
            return obj.map(item => translateRecursively(item));
        }

        // 如果是對象，遍歷對象屬性並遞歸翻譯
        if (obj !== null && typeof obj === 'object') {
            const result = {};
            for (const key in obj) {
                if (Object.prototype.hasOwnProperty.call(obj, key)) {
                    result[key] = translateRecursively(obj[key]);
                }
            }
            return result;
        }

        // 其他類型的值保持不變
        return obj;
    }

    // 如果翻譯字典為空，直接返回原對象
    if (!translations || Object.keys(translations).length === 0) {
        console.warn("No translations available for locale:", lang);
        return source;
    }

    // 對目標對象進行遞歸翻譯
    if (source !== null && typeof source === 'object') {
        return translateRecursively(source);
    }

    return source;
}

/**
 * 對變量切換語言
 * @param targetScope
 * @param source
 */
export async function switchLanguage(targetScope, source) {
    const { translations, lang } = await getTranslationsConfig()
    if (lang === 'zh-cn') {
        return source;
    }

    return {...source, ...translations[targetScope] || {}};
}

/**
 * 對初始化加載的html應用翻譯和本地化的主函數
 */
export async function executeTranslation() {
    const { translations, lang } = await getTranslationsConfig();
    if (lang === 'zh-cn') {
        return;
    }

    console.log("Current Locale: ", lang);
    // 獲取翻譯的 JSON 文件
    if (Object.keys(translations).length === 0) {
        console.warn("No translations found for locale:", lang);
        return;
    }

    // 應用翻譯
    applyTranslations(translations);

    console.log("Translation completed for locale:", lang);
}
