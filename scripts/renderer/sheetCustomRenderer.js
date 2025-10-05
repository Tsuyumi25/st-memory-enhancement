import { BASE, DERIVED, EDITOR, SYSTEM, USER } from '../../core/manager.js';
let sheet = null;
let config = {};
let selectedCustomStyle = null;

function staticPipeline(target) {
    console.log("進入靜態渲染表格");
    let regexReplace = selectedCustomStyle.replace || '';
    if (!regexReplace || regexReplace === '') return target?.element || '<div>表格數據未加載</div>';
    if (!target) return regexReplace;

    // 新增：處理 {{GET::...}} 宏
    regexReplace = regexReplace.replace(/{{GET::\s*([^:]+?)\s*:\s*([A-Z]+\d+)\s*}}/g, (match, tableName, cellAddress) => {
        const sheets = BASE.getChatSheets();
        const sheet = sheets.find(s => s.name === tableName);
        if (!sheet) {
            return `<span style="color: red">[GET: 未找到表格 "${tableName}"]</span>`;
        }

        try {
            const cell = sheet.getCellFromAddress(cellAddress);
            const cellValue = cell ? cell.data.value : undefined;
            return cellValue !== undefined ? cellValue : `<span style="color: orange">[GET: 在 "${tableName}" 中未找到單元格 "${cellAddress}"]</span>`;
        } catch (error) {
            console.error(`Error resolving GET macro for ${tableName}:${cellAddress}`, error);
            return `<span style="color: red">[GET: 處理時出錯]</span>`;
        }
    });

    // 兼容舊的 ##...## 寫法
    regexReplace = regexReplace.replace(/##([^:]+):([A-Z]+\d+)##/g, (match, tableName, cellAddress) => {
        const sheets = BASE.getChatSheets();
        const sheet = sheets.find(s => s.name === tableName);
        if (!sheet) {
            return `<span style="color: red">未找到表格: ${tableName}</span>`;
        }
        
        const cell = sheet.getCellFromAddress(cellAddress);
        return cell ? (cell.data.value || `?`) :
            `<span style="color: red">無單元格: ${cellAddress}</span>`;
    });

    // 原有的處理邏輯
    return regexReplace.replace(/\$(\w)(\d+)/g, (match, colLetter, rowNumber) => {
        const colIndex = colLetter.toUpperCase().charCodeAt(0) - 'A'.charCodeAt(0);
        const rowIndex = parseInt(rowNumber);
        console.log("靜態渲染行:", rowIndex, "靜態渲染列:", colIndex);
        const c = target.findCellByPosition(rowIndex, colIndex);
        console.log("獲取單元格位置：", c, '\n獲取單元格內容：', c.data.value);
        return c ? (c.data.value || `<span style="color: red">?</span>`) :
            `<span style="color: red">無單元格</span>`;
    });
}
/** 從表格實例中提取數據值
 *
 * @param {*} instance - 表格實例對象
 * @returns  -二維數組表格數據
 */
export function loadValueSheetBySheetHashSheet(instance) {
    if (!instance) return;
    return instance.hashSheet.map(row => row.map(hash => {
        const cell = instance.cells.get(hash);
        return cell ? cell.data.value : '';
    }));
}

function toArray(valueSheet, skipTop) {
    return skipTop ? valueSheet.slice(1) : valueSheet; //新增判定是否跳過表頭
}

// 提高兼容性，可以處理非二位數組的情況
/**
 *
 * @param {*table} valueSheet 數據型數據表
 * @param {*boolean} skipTop 是否跳過表頭
 * @returns html格式文本
 */
function toHtml(valueSheet, skipTop = false) {
    if (!Array.isArray(valueSheet)) {
        return "<table></table>"; // 返回空表格
    }

    let html = '<table>';
    let isFirstRow = true;

    for (const row of valueSheet) {
        if (!Array.isArray(row)) {
            continue; // 跳過非數組行
        }

        // 如果skipTop為true且是第一行，則跳過
        if (skipTop && isFirstRow) {
            isFirstRow = false;
            continue;
        }

        html += '<tr>';
        for (const cell of row) {
            html += `<td>${cell ?? ""}</td>`; // 處理可能的 undefined/null
        }
        html += '</tr>';

        isFirstRow = false;
    }
    html += '</table>';
    return html;
}
/**
 *
 * @param {*table} valueSheet 數據型數據表
 * @param {*boolean} skipTop 是否跳過表頭
 * @returns cvs 格式文本
 */
function toCSV(valueSheet, skipTop = false) {

    return skipTop ? valueSheet.slice(1).map(row => row.join(',')).join('\n') : valueSheet.map(row => row.join(',')).join('\n');
}

function toMarkdown(valueSheet) {
    // 將 valueSheet 轉換為 Markdown 表格
    let markdown = '| ' + valueSheet[0].join(' | ') + ' |\n';
    markdown += '| ' + valueSheet[0].map(() => '---').join(' | ') + ' |\n';
    for (let i = 1; i < valueSheet.length; i++) {
        markdown += '| ' + valueSheet[i].join(' | ') + ' |\n';
    }
    return markdown;
}

function toJSON(valueSheet) {
    // 將 valueSheet 轉換為 JSON 格式
    const columns = valueSheet[0];
    const content = valueSheet.slice(1);
    const json = content.map(row => {
        const obj = {};
        for (let i = 0; i < columns.length; i++) {
            obj[columns[i]] = row[i];
        }
        return obj;
    });
    return JSON.stringify(json, null, 2);
}
/**
 * 使用正則解析表格渲染樣式
 * @param {Object} instance 表格對象
 * @param {Object} rendererConfig 渲染配置
 * @returns {string} 渲染後的HTML
 */
function regexReplacePipeline(text) {
    if (!text || text === '') return text;
    if (!selectedCustomStyle) return text;

    // Get regex and replace strings from the configuration
    const regexString = selectedCustomStyle.regex || '';
    const replaceString = selectedCustomStyle.replaceDivide || '';
    // console.log("分離後的替換文本：", replaceString)
    // If either regex or replace is empty, return the original text
    if (!regexString || regexString === '') return text;

    try {
        // Extract regex pattern and flags
        let regexPattern = regexString;
        let regexFlags = '';

        // Check if the regex string is in format /pattern/flags
        const regexParts = regexString.match(/^\/(.*?)\/([gimuy]*)$/);
        if (regexParts) {
            regexPattern = regexParts[1];
            regexFlags = regexParts[2];
        }

        // Create a new RegExp object
        const regex = new RegExp(regexPattern, regexFlags);

        // Process the replacement string to handle escape sequences
        let processedReplaceString = replaceString
            .replace(/\\n/g, '\n')   // Convert \n to actual newlines
            .replace(/\\t/g, '\t')   // Convert \t to actual tabs
            .replace(/\\r/g, '\r')   // Convert \r to actual carriage returns
            .replace(/\\b/g, '\b')   // Convert \b to actual backspace
            .replace(/\\f/g, '\f')   // Convert \f to actual form feed
            .replace(/\\v/g, '\v')   // Convert \v to actual vertical tab
            .replace(/\\\\/g, '\\'); // Convert \\ to actual backslash
        // Apply the regex replacement first，增加特定標籤包裹的循環替換功能
        let result = "";
        let cycleReplace = processedReplaceString.match(/<cycleDivide>([\s\S]*?)<\/cycleDivide>/);  //獲取循環替換字符串

        if (cycleReplace) {
            let cycleReplaceString = cycleReplace[1]; //不含cycleDivide標籤
            const cycleReplaceRegex = cycleReplace[0]; //含cycleDivide標籤
            // console.log("進入循環替換，獲取的循環替換字符串：", '類型：', typeof cycleReplaceString, '內容：', cycleReplaceString);
            processedReplaceString = processedReplaceString.replace(cycleReplaceRegex, "regexTemporaryString"); //臨時替換循環替換字符串
            cycleReplaceString = text.replace(regex, cycleReplaceString); //按正則替換循環字符串代碼
            // console.log("循環替換後的字符串：", cycleReplaceString);
            result = processedReplaceString.replace("regexTemporaryString", cycleReplaceString);
        } else {
            result = text.replace(regex, processedReplaceString);
            // }
            // Now convert newlines to HTML <br> tags to ensure they display properly in HTML
            if (selectedCustomStyle.basedOn !== 'html' && selectedCustomStyle.basedOn !== 'csv') {  //增加條件不是CSV格式的文本，目前測試出CSV使用該代碼會出現渲染錯誤
                result = result.replace(/\n/g, '<br>');
            }
        }
        return result;

    } catch (error) {
        console.error('Error in regex replacement:', error);
        return text; // Return original text on error
    }
}
/**
 * 獲取最近的劇情內容
 * @returns {string} - 獲取最近的劇情內容，正則掉思維連
 */
function getLastPlot() {
    const chat = USER.getContext().chat;
    for (let i = chat.length - 1; i >= 0; i--) {
        if (chat[i].mes != "" && chat[i].is_user == false) {
            const regex1 = "<thinking>[\\s\\S]*?<\/thinking>";
            const regex2 = "臨時停用<tableEdit>[\\s\\S]*?<\/tableEdit>";  //暫時不正則掉tableEdit內容看看效果
            const regex = new RegExp(`${regex1}|${regex2}`, "g")
            return chat[i].mes.replace(regex, '');
        }

    }
}
function triggerValueSheet(valueSheet = [], skipTop, alternateTable) {
    if (!Array.isArray(valueSheet)) {
        return Promise.reject(new Error("valueSheet必須為array類型!"));
    }
    const lastchat = getLastPlot();
    let triggerArray = [];
    let i = 0;
    // console.log("上個聊天內容lastchat：", lastchat);
    // console.log("valueSheet為：", valueSheet);
    // console.log("valueSheet第1行為：", valueSheet[0]);
    // console.log("判定前triggerArray為：", triggerArray);
    if (!alternateTable && !skipTop) {
        i = 1;
    }
    // console.log("觸發數組triggerArray為：", triggerArray, "\ni為：",i);
    for (i; i < valueSheet.length; i++) {
        // console.log("觸發詞是：", valueSheet[i][1], "類型為：", typeof valueSheet[i][1]);
        if (lastchat.includes(valueSheet[i][1])) {
            triggerArray.push(valueSheet[i]);
        }
    }
    return triggerArray;
}
/** 用於初始化文本數據的函數，根據不同的格式要求將表格數據轉換為指定格式的文本。
 *
 * @param {*table} target - 單個表格對象
 * @param {*string} selectedStyle  - 格式配置的對象
 * @returns {*string}  -表格處理後的文本
 */
export function initializeText(target, selectedStyle) {
    let initialize = '';
    // console.log("瞅瞅target是："+target.config.triggerSendToChat); //調試用，正常不開啟
    let valueSheet = target.tableSheet;  // 獲取表格數據，二維數組
    // console.log(target.name,"初始化文本表格：" , valueSheet);
    // 新增，判斷是否需要觸發sendToChat
    if (target.config.triggerSendToChat) {
        // console.log(target.name + "開啟觸發推送" + valueSheet);
        valueSheet = triggerValueSheet(valueSheet, target.config.skipTop, target.config.alternateTable);
        // console.log(target.name + "檢索後valueSheet是否為數組：" + Array.isArray(valueSheet) + "\n檢索後valueSheet最後是什麼：" + valueSheet);
    }
    const method = selectedStyle.basedOn || 'array';
    switch (method) {
        case 'array':
            initialize = toArray(valueSheet, target.config.skipTop);
            break;
        case 'html':
            initialize = toHtml(valueSheet, target.config.skipTop);
            break;
        case 'csv':
            initialize = toCSV(valueSheet, target.config.skipTop);
            break;
        case 'markdown':
            initialize = toMarkdown(valueSheet);
            break;
        case 'json':
            initialize = toJSON(valueSheet);
            break;
        default:
            console.error('不支持的格式:', method);
    }
    // console.log('初始化值:', method, initialize);
    return initialize;
}

/**用於處理正則表達式替換流程的管道函數
 *
 * @param {Object} target - 單個表格對象
 * @param {Object} rendererConfig 渲染配置
 * @returns {string} 渲染後的HTML
 */
function regexPipeline(target, selectedStyle = selectedCustomStyle) {
    const initText = initializeText(target, selectedStyle);  //初始化文本
    // console.log(target.name,"初始化文本：", initText);
    let result = selectedStyle.replace || '';
    // console.log("初始化文本的長度", result.length);
    const r = result ? regexReplacePipeline(initText) : initText;  //沒有替換內容則顯示初始化內容，有則進行正則替換
    // console.log("替換後的結果：",r)
    return r
}
/** 根據不同的自定義樣式模式來渲染目標元素的函數
 *
 * @param {*table} target - 單個表格，要渲染的目標對象，包含需要渲染的元素
 * @returns {*Html} 處理後的HTML字符串
 */
function executeRendering(target) {
    let resultHtml = target?.element || '<div>表格數據未加載</div>';
    if (config.useCustomStyle === false) {
        // resultHtml = target?.element || '<div>表格數據未加載</div>';
        throw new Error('未啟用自定義樣式，你需要在 parseSheetRender 外部排除 config.useCustomStyle === false 的情況');
    }
    if (selectedCustomStyle.mode === 'regex') {
        resultHtml = regexPipeline(target);
    } else if (selectedCustomStyle.mode === 'simple') {
        resultHtml = staticPipeline(target);
    }
    return resultHtml;
}

/**
 * 解析表格渲染樣式
 * @param {Object} instance 表格對象
 * @param {Object} rendererConfig 渲染配置
 * @returns {string} 渲染後的HTML
 */
export function parseSheetRender(instance, rendererConfig = undefined) {
    let config;
    if (rendererConfig !== undefined) {
        config = rendererConfig;
    } else {
        // 直接使用 instance 的 config
        config = instance.config || {};  // 修改這裡
    }

    // 添加防禦性編程
    if (!config.customStyles) {
        config.customStyles = {};
    }
    if (!config.selectedCustomStyleKey) {
        config.selectedCustomStyleKey = 'default'; // 使用默認自定義樣式
    }

    selectedCustomStyle = config.customStyles[config.selectedCustomStyleKey] || {};

    const r = executeRendering(instance);
    return r;
}
