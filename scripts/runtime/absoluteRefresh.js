// absoluteRefresh.js
import { BASE, DERIVED, EDITOR, SYSTEM, USER } from '../../core/manager.js';
import {  convertOldTablesToNewSheets, executeTableEditActions, getTableEditTag } from "../../index.js";
import JSON5 from '../../utils/json5.min.mjs'
import { updateSystemMessageTableStatus } from "../renderer/tablePushToChat.js";
import { TableTwoStepSummary } from "./separateTableUpdate.js";
import { estimateTokenCount, handleCustomAPIRequest, handleMainAPIRequest } from "../settings/standaloneAPI.js";
import { profile_prompts } from "../../data/profile_prompts.js";
import { Form } from '../../components/formManager.js';
import { refreshRebuildTemplate } from "../settings/userExtensionSetting.js"
import { safeParse } from '../../utils/stringUtil.js';

// 在解析響應後添加驗證
function validateActions(actions) {
    if (!Array.isArray(actions)) {
        console.error('操作列表必須是數組');
        return false;
    }
    return actions.every(action => {
        // 檢查必要字段
        if (!action.action || !['insert', 'update', 'delete'].includes(action.action.toLowerCase())) {
            console.error(`無效的操作類型: ${action.action}`);
            return false;
        }
        if (typeof action.tableIndex !== 'number') {
            console.error(`tableIndex 必須是數字: ${action.tableIndex}`);
            return false;
        }
        if (action.action !== 'insert' && typeof action.rowIndex !== 'number') {
            console.error(`rowIndex 必須是數字: ${action.rowIndex}`);
            return false;
        }
        // 檢查 data 字段
        if (action.data && typeof action.data === 'object') {
            const invalidKeys = Object.keys(action.data).filter(k => !/^\d+$/.test(k));
            if (invalidKeys.length > 0) {
                console.error(`發現非數字鍵: ${invalidKeys.join(', ')}`);
                return false;
            }
        }
        return true;
    });
}

function confirmTheOperationPerformed(content) {
    console.log('content:', content);
    return `
<div class="wide100p padding5 dataBankAttachments">
    <div class="refresh-title-bar">
        <h2 class="refresh-title"> 請確認以下操作 </h2>
        <div>

        </div>
    </div>
    <div id="tableRefresh" class="refresh-scroll-content">
        <div>
            <div class="operation-list-container"> ${content.map(table => {
        return `
<h3 class="operation-list-title">${table.tableName}</h3>
<div class="operation-list">
    <table class="tableDom sheet-table">
        <thead>
            <tr>
                ${table.columns.map(column => `<th>${column}</th>`).join('')}
            </tr>
        </thead>
        <tbody>
            ${table.content.map(row => `
            <tr>
                ${row.map(cell => `<td>${cell}</td>`).join('')}
            </tr>
            `).join('')}
        </tbody>
    </table>
</div>
<hr>
`;
    }).join('')}
            </div>
        </div>
    </div>
</div>

<style>
    .operation-list-title {
        text-align: left;
        margin-top: 10px;
    }
    .operation-list-container {
        display: flex;
        flex-wrap: wrap;
    }
    .operation-list {
        width: 100%;
        max-width: 100%;
        overflow: auto;
    }
</style>
`;
}



/**
 * 初始化表格刷新類型選擇器
 * 根據profile_prompts對象動態生成下拉選擇器的選項
 */
export function initRefreshTypeSelector() {
    const $selector = $('#table_refresh_type_selector');
    if (!$selector.length) return;

    // 清空並重新添加選項
    $selector.empty();

    // 遍歷profile_prompts對象，添加選項
    Object.entries(profile_prompts).forEach(([key, value]) => {
        const option = $('<option></option>')
            .attr('value', key)
            .text((() => {
                switch (value.type) {
                    case 'refresh':
                        return '**舊** ' + (value.name || key);
                    case 'third_party':
                        return '**第三方作者** ' + (value.name || key);
                    default:
                        return value.name || key;
                }
            })());
        $selector.append(option);
    });

    // 如果沒有選項，添加默認選項
    if ($selector.children().length === 0) {
        $selector.append($('<option></option>').attr('value', 'rebuild_base').text('~~~看到這個選項說明出問題了~~~~'));
    }

    console.log('表格刷新類型選擇器已更新');

    // // 檢查現有選項是否與profile_prompts一致
    // let needsUpdate = false;
    // const currentOptions = $selector.find('option').map(function() {
    //     return {
    //         value: $(this).val(),
    //         text: $(this).text()
    //     };
    // }).get();

    // // 檢查選項數量是否一致
    // if (currentOptions.length !== Object.keys(profile_prompts).length) {
    //     needsUpdate = true;
    // } else {
    //     // 檢查每個選項的值和文本是否一致
    //     Object.entries(profile_prompts).forEach(([key, value]) => {
    //         const currentOption = currentOptions.find(opt => opt.value === key);
    //         if (!currentOption ||
    //             currentOption.text !== ((value.type=='refresh'? '**舊** ':'')+value.name|| key)) {
    //             needsUpdate = true;
    //         }
    //     });
    // }

    // // 不匹配時清空並重新添加選項
    // if (needsUpdate) {
    //     $selector.empty();

    //     // 遍歷profile_prompts對象，添加選項
    //     Object.entries(profile_prompts).forEach(([key, value]) => {
    //         const option = $('<option></option>')
    //             .attr('value', key)
    //             .text((value.type=='refresh'? '**舊** ':'')+value.name|| key);
    //         $selector.append(option);
    //     });

    //     // 如果沒有選項，添加默認選項
    //     if ($selector.children().length === 0) {
    //         $selector.append($('<option></option>').attr('value', 'rebuild_base').text('~~~看到這個選項說明出問題了~~~~'));
    //     }

    //     console.log('表格刷新類型選擇器已更新');
}



/**
 * 根據選擇的刷新類型獲取對應的提示模板並調用rebuildTableActions
 * @param {string} templateName 提示模板名稱
 * @param {string} additionalPrompt 附加的提示內容
 * @param {boolean} force 是否強制刷新,不顯示確認對話框
 * @param {boolean} isSilentUpdate 是否靜默更新,不顯示操作確認
 * @param {string} chatToBeUsed 要使用的聊天記錄,為空則使用最近的聊天記錄
 * @returns {Promise<void>}
 */
export async function getPromptAndRebuildTable(templateName = '', additionalPrompt, force, isSilentUpdate = USER.tableBaseSetting.bool_silent_refresh, chatToBeUsed = '') {
    let r = '';
    try {
        r = await rebuildTableActions(force || true, isSilentUpdate, chatToBeUsed);
        return r;
    } catch (error) {
        console.error('總結失敗:', error);
        EDITOR.error(`總結失敗: ${error.message}`);
    }
}

/**
 * 重新生成完整表格
 * @param {*} force 是否強制刷新
 * @param {*} silentUpdate  是否靜默更新
 * @param chatToBeUsed
 * @returns
 */
export async function rebuildTableActions(force = false, silentUpdate = USER.tableBaseSetting.bool_silent_refresh, chatToBeUsed = '') {
    // #region 表格總結執行
    let r = '';
    if (!SYSTEM.lazy('rebuildTableActions', 1000)) return;

    console.log('開始重新生成完整表格');
    const isUseMainAPI = $('#use_main_api').prop('checked');
    try {
        const { piece } = BASE.getLastSheetsPiece();
        if (!piece) {
            throw new Error('findLastestTableData 未返回有效的表格數據');
        }
        const latestTables = BASE.hashSheetsToSheets(piece.hash_sheets).filter(sheet => sheet.enable);
        DERIVED.any.waitingTable = latestTables;
        DERIVED.any.waitingTableIdMap = latestTables.map(table => table.uid);

        const tableJson = latestTables.map((table, index) => ({...table.getReadableJson(), tableIndex: index}));
        const tableJsonText = JSON.stringify(tableJson);

        // 提取表頭信息
        const tableHeaders = latestTables.map(table => {
            return {
                tableId: table.uid,
                headers: table.getHeader()
            };
        });
        const tableHeadersText = JSON.stringify(tableHeaders);

        console.log('表頭數據 (JSON):', tableHeadersText);
        console.log('重整理 - 最新的表格數據:', tableJsonText);

        // 獲取最近clear_up_stairs條聊天記錄
        const chat = USER.getContext().chat;
        const lastChats = chatToBeUsed === '' ? await getRecentChatHistory(chat,
            USER.tableBaseSetting.clear_up_stairs,
            USER.tableBaseSetting.ignore_user_sent,
            USER.tableBaseSetting.rebuild_token_limit_value
        ) : chatToBeUsed;

        // 構建AI提示
        const select = USER.tableBaseSetting.lastSelectedTemplate ?? "rebuild_base"
        const template = select === "rebuild_base" ? {
            name: "rebuild_base",
            system_prompt: USER.tableBaseSetting.rebuild_default_system_message_template,
            user_prompt_begin: USER.tableBaseSetting.rebuild_default_message_template,
        } : USER.tableBaseSetting.rebuild_message_template_list[select]
        if (!template) {
            console.error('未找到對應的提示模板，請檢查配置', select, template);
            EDITOR.error('未找到對應的提示模板，請檢查配置');
            return;
        }
        let systemPrompt = template.system_prompt
        let userPrompt = template.user_prompt_begin;

        let parsedSystemPrompt

        try {
            parsedSystemPrompt = JSON5.parse(systemPrompt)
            console.log('解析後的 systemPrompt:', parsedSystemPrompt);
        } catch (error) {
            console.log("未解析成功", error)
            parsedSystemPrompt = systemPrompt
        }

        const replacePrompt = (input) => {
            let output = input
            output = output.replace(/\$0/g, tableJsonText);
            output = output.replace(/\$1/g, lastChats);
            output = output.replace(/\$2/g, tableHeadersText);
            output = output.replace(/\$3/g, DERIVED.any.additionalPrompt ?? '');
            return output
        }

        if (typeof parsedSystemPrompt === 'string') {
            // 搜索systemPrompt中的$0和$1字段，將$0替換成originText，將$1替換成lastChats
            parsedSystemPrompt = replacePrompt(parsedSystemPrompt);
        } else {
            parsedSystemPrompt = parsedSystemPrompt.map(mes => ({ ...mes, content: replacePrompt(mes.content) }))
        }


        // 搜索userPrompt中的$0和$1字段，將$0替換成originText，將$1替換成lastChats，將$2替換成空表頭
        userPrompt = userPrompt.replace(/\$0/g, tableJsonText);
        userPrompt = userPrompt.replace(/\$1/g, lastChats);
        userPrompt = userPrompt.replace(/\$2/g, tableHeadersText);
        userPrompt = userPrompt.replace(/\$3/g, DERIVED.any.additionalPrompt ?? '');

        console.log('systemPrompt:', parsedSystemPrompt);
        // console.log('userPrompt:', userPrompt);

        // 生成響應內容
        let rawContent;
        if (isUseMainAPI) {
            try {
                rawContent = await handleMainAPIRequest(parsedSystemPrompt, userPrompt);
                if (rawContent === 'suspended') {
                    EDITOR.info('操作已取消');
                    return
                }
            } catch (error) {
                EDITOR.clear();
                EDITOR.error('主API請求錯誤: ' , error.message, error);
                console.error('主API請求錯誤:', error);
            }
        }
        else {
            try {
                rawContent = await handleCustomAPIRequest(parsedSystemPrompt, userPrompt);
                if (rawContent === 'suspended') {
                    EDITOR.clear();
                    EDITOR.info('操作已取消');
                    return
                }
            } catch (error) {
                EDITOR.clear();
                EDITOR.error('自定義API請求錯誤: ' , error.message, error);
            }
        }
        console.log('rawContent:', rawContent);

        // 檢查 rawContent 是否有效
        if (typeof rawContent !== 'string') {
            EDITOR.clear();
            EDITOR.error('API響應內容無效，無法繼續處理表格。');
            console.error('API響應內容無效，rawContent:', rawContent);
            return;
        }

        if (!rawContent.trim()) {
            EDITOR.clear();
            EDITOR.error('API響應內容為空，空回覆一般是破限問題');
            console.error('API響應內容為空，rawContent:', rawContent);
            return;
        }

        const temp = USER.tableBaseSetting.rebuild_message_template_list[USER.tableBaseSetting.lastSelectedTemplate];
        if (temp && temp.parseType === 'text') {
            showTextPreview(rawContent);
        }

        console.log('響應內容如下：', rawContent);
        let cleanContentTable = null;
        try{
            const parsed = safeParse(rawContent);
            cleanContentTable = Array.isArray(parsed) ? parsed[parsed.length - 1] : parsed;
        }catch (error) {
            console.error('解析響應內容失敗:', error);
            EDITOR.clear();
            EDITOR.error('解析響應內容失敗，請檢查API返回的內容是否符合預期格式。', error.message, error);
            showErrorTextPreview(rawContent);
            return;
        }
        
        console.log('cleanContent:', cleanContentTable);

        //將表格保存回去
        if (cleanContentTable) {
            try {
                // 驗證數據格式
                if (!Array.isArray(cleanContentTable)) {
                    throw new Error("生成的新表格數據不是數組");
                }

                // 如果不是靜默更新，顯示操作確認
                if (!silentUpdate) {
                    // 將uniqueActions內容推送給用戶確認是否繼續
                    const confirmContent = confirmTheOperationPerformed(cleanContentTable);
                    const tableRefreshPopup = new EDITOR.Popup(confirmContent, EDITOR.POPUP_TYPE.TEXT, '', { okButton: "繼續", cancelButton: "取消" });
                    EDITOR.clear();
                    await tableRefreshPopup.show();
                    if (!tableRefreshPopup.result) {
                        EDITOR.info('操作已取消');
                        return;
                    }
                }

                // 更新聊天記錄
                const { piece } = USER.getChatPiece()
                if (piece) {
                    for (const index in cleanContentTable) {
                        let sheet;
                        const table = cleanContentTable[index];
                        if (table.tableUid){
                            sheet = BASE.getChatSheet(table.tableUid)
                        }else if(table.tableIndex !== undefined) {
                            const uid = DERIVED.any.waitingTableIdMap[table.tableIndex]
                            sheet = BASE.getChatSheet(uid)
                        }else{
                            const uid = DERIVED.any.waitingTableIdMap[index]
                            sheet = BASE.getChatSheet(uid)
                        }
                        if(!sheet) {
                            console.error(`無法找到表格 ${table.tableName} 對應的sheet`);
                            continue;
                        }
                        const valueSheet = [table.columns, ...table.content].map(row => ['', ...row])
                        sheet.rebuildHashSheetByValueSheet(valueSheet);
                        sheet.save(piece, true)
                    }
                    await USER.getContext().saveChat(); // 等待保存完成
                } else {
                    throw new Error("聊天記錄為空，請至少有一條聊天記錄後再總結");
                }

                BASE.refreshContextView();
                updateSystemMessageTableStatus();
                EDITOR.success('生成表格成功！');
            } catch (error) {
                console.error('保存表格時出錯:', error);
                EDITOR.error(`生成表格失敗`, error.message, error);
            }
        } else {
            EDITOR.error("生成表格保存失敗：內容為空");
            true
        }

    } catch (e) {
        console.error('Error in rebuildTableActions:', e);
        return;
    } finally {

    }
    // #endregion
}

async function showTextPreview(text) {
    const previewHtml = `
        <div>
            <span style="margin-right: 10px;">返回的總結結果，請複製後使用</span>
        </div>
        <textarea rows="10" style="width: 100%">${text}</textarea>
    `;

    const popup = new EDITOR.Popup(previewHtml, EDITOR.POPUP_TYPE.TEXT, '', { wide: true });
    await popup.show();
}

async function showErrorTextPreview(text) {
    const previewHtml = `
        <div>
            <span style="margin-right: 10px;">這是AI返回的信息，無法被腳本解析而停止</span>
        </div>
        <textarea rows="10" style="width: 100%">${text}</textarea>
    `;

    const popup = new EDITOR.Popup(previewHtml, EDITOR.POPUP_TYPE.TEXT, '', { wide: true });
    await popup.show();
}

export async function rebuildSheets() {
    const container = document.createElement('div');
    console.log('測試開始');


    const style = document.createElement('style');
    style.innerHTML = `
        .rebuild-preview-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .rebuild-preview-text {
            display: flex;
            justify-content: left
        }
    `;
    container.appendChild(style);

    // Replace jQuery append with standard DOM methods
    const h3Element = document.createElement('h3');
    h3Element.textContent = '重建表格數據';
    container.appendChild(h3Element);

    const previewDiv1 = document.createElement('div');
    previewDiv1.className = 'rebuild-preview-item';
    previewDiv1.innerHTML = `<span>執行完畢後確認？：</span>${USER.tableBaseSetting.bool_silent_refresh ? '否' : '是'}`;
    container.appendChild(previewDiv1);

    const previewDiv2 = document.createElement('div');
    previewDiv2.className = 'rebuild-preview-item';
    previewDiv2.innerHTML = `<span>API：</span>${USER.tableBaseSetting.use_main_api ? '使用主API' : '使用備用API'}`;
    container.appendChild(previewDiv2);

    const hr = document.createElement('hr');
    container.appendChild(hr);

    // 創建選擇器容器
    const selectorContainer = document.createElement('div');
    container.appendChild(selectorContainer);

    // 添加提示模板選擇器
    const selectorContent = document.createElement('div');
    selectorContent.innerHTML = `
        <span class="rebuild-preview-text" style="margin-top: 10px">提示模板：</span>
        <select id="rebuild_template_selector" class="rebuild-preview-text text_pole" style="width: 100%">
            <option value="">加載中...</option>
        </select>
        <span class="rebuild-preview-text" style="margin-top: 10px">模板信息：</span>
        <div id="rebuild_template_info" class="rebuild-preview-text" style="margin-top: 10px"></div>
        <span class="rebuild-preview-text" style="margin-top: 10px">其他要求：</span>
        <textarea id="rebuild_additional_prompt" class="rebuild-preview-text text_pole" style="width: 100%; height: 80px;"></textarea>
    `;
    selectorContainer.appendChild(selectorContent);

    // 初始化選擇器選項
    const $selector = $(selectorContent.querySelector('#rebuild_template_selector'))
    const $templateInfo = $(selectorContent.querySelector('#rebuild_template_info'))
    const $additionalPrompt = $(selectorContent.querySelector('#rebuild_additional_prompt'))
    $selector.empty(); // 清空加載中狀態

    const temps = USER.tableBaseSetting.rebuild_message_template_list
    // 添加選項
    Object.entries(temps).forEach(([key, prompt]) => {

        $selector.append(
            $('<option></option>')
                .val(key)
                .text(prompt.name || key)
        );
    });

    // 設置默認選中項
    // 從USER中讀取上次選擇的選項，如果沒有則使用默認值
    const defaultTemplate = USER.tableBaseSetting?.lastSelectedTemplate || 'rebuild_base';
    $selector.val(defaultTemplate);
    // 更新模板信息顯示
    if (defaultTemplate === 'rebuild_base') {
        $templateInfo.text("默認模板，適用於Gemini，Grok，DeepSeek，使用聊天記錄和表格信息重建表格，應用於初次填表、表格優化等場景。破限來源於TT老師。");
    } else {
        const templateInfo = temps[defaultTemplate]?.info || '無模板信息';
        $templateInfo.text(templateInfo);
    }


    // 監聽選擇器變化
    $selector.on('change', function () {
        const selectedTemplate = $(this).val();
        const template = temps[selectedTemplate];
        $templateInfo.text(template.info || '無模板信息');
    })



    const confirmation = new EDITOR.Popup(container, EDITOR.POPUP_TYPE.CONFIRM, '', {
        okButton: "繼續",
        cancelButton: "取消"
    });

    await confirmation.show();
    if (confirmation.result) {
        const selectedTemplate = $selector.val();
        const additionalPrompt = $additionalPrompt.val();
        USER.tableBaseSetting.lastSelectedTemplate = selectedTemplate; // 保存用戶選擇的模板
        DERIVED.any.additionalPrompt = additionalPrompt; // 保存附加提示內容
        getPromptAndRebuildTable();
    }
}


// 將tablesData解析回Table數組
function tableDataToTables(tablesData) {
    return tablesData.map(item => {
        // 強制確保 columns 是數組，且元素為字符串
        const columns = Array.isArray(item.columns)
            ? item.columns.map(col => String(col)) // 強制轉換為字符串
            : inferColumnsFromContent(item.content); // 從 content 推斷
        return {
            tableName: item.tableName || '未命名錶格',
            columns,
            content: item.content || [],
            insertedRows: item.insertedRows || [],
            updatedRows: item.updatedRows || []
        }
    });
}

function inferColumnsFromContent(content) {
    if (!content || content.length === 0) return [];
    const firstRow = content[0];
    return firstRow.map((_, index) => `列${index + 1}`);
}

/**
* 提取聊天記錄獲取功能
* 提取最近的chatStairs條聊天記錄
* @param {Array} chat - 聊天記錄數組
* @param {number} chatStairs - 要提取的聊天記錄數量
* @param {boolean} ignoreUserSent - 是否忽略用戶發送的消息
* @param {number|null} tokenLimit - 最大token限制，null表示無限制，優先級高於chatStairs
* @returns {string} 提取的聊天記錄字符串
*/
async function getRecentChatHistory(chat, chatStairs, ignoreUserSent = false, tokenLimit = 0) {
    let filteredChat = chat;

    // 處理忽略用戶發送消息的情況
    if (ignoreUserSent && chat.length > 0) {
        filteredChat = chat.filter(c => c.is_user === false);
    }

    // 有效記錄提示
    if (filteredChat.length < chatStairs && tokenLimit === 0) {
        EDITOR.success(`當前有效記錄${filteredChat.length}條，小於設置的${chatStairs}條`);
    }

    const collected = [];
    let totalTokens = 0;

    // 從最新記錄開始逆序遍歷
    for (let i = filteredChat.length - 1; i >= 0; i--) {
        // 格式化消息並清理標籤
        const currentStr = `${filteredChat[i].name}: ${filteredChat[i].mes}`
            .replace(/<tableEdit>[\s\S]*?<\/tableEdit>/g, '');

        // 計算Token
        const tokens = await estimateTokenCount(currentStr);

        // 如果是第一條消息且token數超過限制，直接添加該消息
        if (i === filteredChat.length - 1 && tokenLimit !== 0 && tokens > tokenLimit) {
            totalTokens = tokens;
            EDITOR.success(`最近的聊天記錄Token數為${tokens}，超過設置的${tokenLimit}限制，將直接使用該聊天記錄`);
            console.log(`最近的聊天記錄Token數為${tokens}，超過設置的${tokenLimit}限制，將直接使用該聊天記錄`);
            collected.push(currentStr);
            break;
        }

        // Token限制檢查
        if (tokenLimit !== 0 && (totalTokens + tokens) > tokenLimit) {
            EDITOR.success(`本次發送的聊天記錄Token數約為${totalTokens}，共計${collected.length}條`);
            console.log(`本次發送的聊天記錄Token數約為${totalTokens}，共計${collected.length}條`);
            break;
        }

        // 更新計數
        totalTokens += tokens;
        collected.push(currentStr);

        // 當 tokenLimit 為 0 時，進行聊天記錄數量限制檢查
        if (tokenLimit === 0 && collected.length >= chatStairs) {
            break;
        }
    }

    // 按時間順序排列並拼接
    const chatHistory = collected.reverse().join('\n');
    return chatHistory;
}

/**
 * 修復表格格式
 * @param {string} inputText - 輸入的文本
 * @returns {string} 修復後的文本
 * */
function fixTableFormat(inputText) {
    try {
        return safeParse(inputText);
    } catch (error) {
        console.error("修復失敗:", error);
        const popup = new EDITOR.Popup(`腳本無法解析返回的數據，可能是破限力度問題，也可能是輸出掉格式。這裡是返回的數據：<div>${inputText}</div>`, EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "確定" });
        popup.show();
        throw new Error('無法解析表格數據');
    }
}

window.fixTableFormat = fixTableFormat; // 暴露給全局

/**
 * 修改重整理模板
 */
export async function modifyRebuildTemplate() {
    const selectedTemplate = USER.tableBaseSetting.lastSelectedTemplate;
    const sheetConfig = {
        formTitle: "編輯表格總結模板",
        formDescription: "設置總結時的提示詞結構，$0為當前表格數據，$1為上下文聊天記錄，$2為表格模板[表頭]數據，$3為用戶輸入的附加提示",
        fields: [
            { label: '模板名字：', type: 'label', text: selectedTemplate },
            { label: '系統提示詞', type: 'textarea', rows: 6, dataKey: 'system_prompt', description: '(填寫破限，或者直接填寫提示詞整體json結構，填寫結構的話，整理規則將被架空)' },
            { label: '總結規則', type: 'textarea', rows: 6, dataKey: 'user_prompt_begin', description: '(用於給AI說明怎麼重新整理）' },
        ],
    }
    let initialData = null
    if (selectedTemplate === 'rebuild_base')
        return EDITOR.warning('默認模板不能修改，請新建模板');
    else
        initialData = USER.tableBaseSetting.rebuild_message_template_list[selectedTemplate]
    const formInstance = new Form(sheetConfig, initialData);
    const popup = new EDITOR.Popup(formInstance.renderForm(), EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "保存", allowVerticalScrolling: true, cancelButton: "取消" });
    await popup.show();
    if (popup.result) {
        const result = formInstance.result();
        USER.tableBaseSetting.rebuild_message_template_list = {
            ...USER.tableBaseSetting.rebuild_message_template_list,
            [selectedTemplate]: {
                ...result,
                name: selectedTemplate,
            }
        }
        EDITOR.success(`修改模板 "${selectedTemplate}" 成功`);
    }
}
/*         

/**
 * 新建重整理模板
 */
export async function newRebuildTemplate() {
    const sheetConfig = {
        formTitle: "新建表格總結模板",
        formDescription: "設置表格總結時的提示詞結構，$0為當前表格數據，$1為上下文聊天記錄，$2為表格模板[表頭]數據，$3為用戶輸入的附加提示",
        fields: [
            { label: '模板名字', type: 'text', dataKey: 'name' },
            { label: '系統提示詞', type: 'textarea', rows: 6, dataKey: 'system_prompt', description: '(填寫破限，或者直接填寫提示詞整體json結構，填寫結構的話，整理規則將被架空)' },
            { label: '整理規則', type: 'textarea', rows: 6, dataKey: 'user_prompt_begin', description: '(用於給AI說明怎麼重新整理）' },
        ],
    }
    const initialData = {
        name: "新表格總結模板",
        system_prompt: USER.tableBaseSetting.rebuild_default_system_message_template,
        user_prompt_begin: USER.tableBaseSetting.rebuild_default_message_template,
    };
    const formInstance = new Form(sheetConfig, initialData);
    const popup = new EDITOR.Popup(formInstance.renderForm(), EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "保存", allowVerticalScrolling: true, cancelButton: "取消" });
    await popup.show();
    if (popup.result) {
        const result = formInstance.result();
        const name = createUniqueName(result.name)
        result.name = name;
        USER.tableBaseSetting.rebuild_message_template_list = {
            ...USER.tableBaseSetting.rebuild_message_template_list,
            [name]: result
        }
        USER.tableBaseSetting.lastSelectedTemplate = name;
        refreshRebuildTemplate()
        EDITOR.success(`新建模板 "${name}" 成功`);
    }
}

/**
 * 創建不重複的名稱
 * @param {string} baseName - 基礎名稱
 */
function createUniqueName(baseName) {
    let name = baseName;
    let counter = 1;
    while (USER.tableBaseSetting.rebuild_message_template_list[name]) {
        name = `${baseName} (${counter})`;
        counter++;
    }
    return name;
}

/**
 * 刪除重整理模板
 */
export async function deleteRebuildTemplate() {
    const selectedTemplate = USER.tableBaseSetting.lastSelectedTemplate;
    if (selectedTemplate === 'rebuild_base') {
        return EDITOR.warning('默認模板不能刪除');
    }
    const confirmation = await EDITOR.callGenericPopup('是否刪除此模板？', EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "繼續", cancelButton: "取消" });
    if (confirmation) {
        const newTemplates = {};
        Object.values(USER.tableBaseSetting.rebuild_message_template_list).forEach((template) => {
            if (template.name !== selectedTemplate) {
                newTemplates[template.name] = template;
            }
        });
        USER.tableBaseSetting.rebuild_message_template_list = newTemplates;
        USER.tableBaseSetting.lastSelectedTemplate = 'rebuild_base';
        refreshRebuildTemplate();
        EDITOR.success(`刪除模板 "${selectedTemplate}" 成功`);
    }
}

/**
 * 導出重整理模板
 */
export async function exportRebuildTemplate() {
    const selectedTemplate = USER.tableBaseSetting.lastSelectedTemplate;
    if (selectedTemplate === 'rebuild_base') {
        return EDITOR.warning('默認模板不能導出');
    }
    const template = USER.tableBaseSetting.rebuild_message_template_list[selectedTemplate];
    if (!template) {
        return EDITOR.error(`未找到模板 "${selectedTemplate}"`);
    }
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedTemplate}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    EDITOR.success(`導出模板 "${selectedTemplate}" 成功`);
}

/**
 * 導入重整理模板
 */
export async function importRebuildTemplate() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.style.display = 'none';
    document.body.appendChild(input);

    input.addEventListener('change', async (event) => {
        const file = event.target.files[0];
        if (!file) {
            EDITOR.error('未選擇文件');
            return;
        }
        try {
            const text = await file.text();
            const template = JSON.parse(text);
            if (!template.name || !template.system_prompt || !template.user_prompt_begin) {
                throw new Error('無效的模板格式');
            }
            const name = createUniqueName(template.name);
            template.name = name;
            USER.tableBaseSetting.rebuild_message_template_list = {
                ...USER.tableBaseSetting.rebuild_message_template_list,
                [name]: template
            };
            USER.tableBaseSetting.lastSelectedTemplate = name;
            refreshRebuildTemplate();
            EDITOR.success(`導入模板 "${name}" 成功`);
        } catch (error) {
            EDITOR.error(`導入失敗`, error.message, error);
        } finally {
            document.body.removeChild(input);
        }
    });

    input.click();
}

/**
 * 手動觸發一次分步填表
 */
export async function triggerStepByStepNow() {
    console.log('[Memory Enhancement] Manually triggering step-by-step update...');
    TableTwoStepSummary("manual")
}

/**
 * 執行增量更新（可用於普通刷新和分步總結）
 * @param {string} chatToBeUsed - 要使用的聊天記錄, 為空則使用最近的聊天記錄
 * @param {string} originTableText - 當前表格的文本表示
 * @param {Array} referencePiece - 參考用的piece
 * @param {boolean} useMainAPI - 是否使用主API
 * @param {boolean} silentUpdate - 是否靜默更新,不顯示操作確認
 * @param {boolean} [isSilentMode=false] - 是否以靜默模式運行API調用（不顯示加載提示）
 * @returns {Promise<string>} 'success', 'suspended', 'error', or empty
 */
export async function executeIncrementalUpdateFromSummary(
    chatToBeUsed = '',
    originTableText,
    finalPrompt,
    referencePiece,
    useMainAPI,
    silentUpdate = USER.tableBaseSetting.bool_silent_refresh,
    isSilentMode = false
) {
    if (!SYSTEM.lazy('executeIncrementalUpdate', 1000)) return '';

    try {
        DERIVED.any.waitingPiece = referencePiece;
        const separateReadContextLayers = Number($('#separateReadContextLayers').val());
        const contextChats = await getRecentChatHistory(USER.getContext().chat, separateReadContextLayers, true);
        const summaryChats = chatToBeUsed;

        // 獲取角色世界書內容
        let lorebookContent = '';
        if (USER.tableBaseSetting.separateReadLorebook && window.TavernHelper) {
            try {
                const charLorebooks = await window.TavernHelper.getCharLorebooks({ type: 'all' });
                const bookNames = [];
                if (charLorebooks.primary) {
                    bookNames.push(charLorebooks.primary);
                }
                if (charLorebooks.additional && charLorebooks.additional.length > 0) {
                    bookNames.push(...charLorebooks.additional);
                }

                for (const bookName of bookNames) {
                    if (bookName) {
                        const entries = await window.TavernHelper.getLorebookEntries(bookName);
                        if (entries && entries.length > 0) {
                            lorebookContent += entries.map(entry => entry.content).join('\n');
                        }
                    }
                }
            } catch (e) {
                console.error('[Memory Enhancement] Error fetching lorebook content:', e);
            }
        }

        let systemPromptForApi;
        let userPromptForApi;

        console.log("[Memory Enhancement] Step-by-step summary: Parsing and using multi-message template string.");
        const stepByStepPromptString = USER.tableBaseSetting.step_by_step_user_prompt;
        let promptMessages;

        try {
            promptMessages = JSON5.parse(stepByStepPromptString);
            if (!Array.isArray(promptMessages) || promptMessages.length === 0) {
                throw new Error("Parsed prompt is not a valid non-empty array.");
            }
        } catch (e) {
            console.error("Error parsing step_by_step_user_prompt string:", e, "Raw string:", stepByStepPromptString);
            EDITOR.error("獨立填表提示詞格式錯誤，無法解析。請檢查插件設置。", e.message, e);
            return 'error';
        }

        const replacePlaceholders = (text) => {
            if (typeof text !== 'string') return '';
            text = text.replace(/(?<!\\)\$0/g, () => originTableText);
            text = text.replace(/(?<!\\)\$1/g, () => contextChats);
            text = text.replace(/(?<!\\)\$2/g, () => summaryChats);
            text = text.replace(/(?<!\\)\$3/g, () => finalPrompt);
            text = text.replace(/(?<!\\)\$4/g, () => lorebookContent);
            return text;
        };

        // 完整處理消息數組，替換每個消息中的佔位符
        const processedMessages = promptMessages.map(msg => ({
            ...msg,
            content: replacePlaceholders(msg.content)
        }));

        // 將處理後的完整消息數組傳遞給API請求處理函數
        systemPromptForApi = processedMessages;
        userPromptForApi = null; // 在這種情況下，userPromptForApi 不再需要

        console.log("Step-by-step: Prompts constructed from parsed multi-message template and sent as an array.");

        // 打印將要發送到API的最終數據
        if (Array.isArray(systemPromptForApi)) {
            console.log('API-bound data (as message array):', systemPromptForApi);
            const totalContent = systemPromptForApi.map(m => m.content).join('');
            console.log('Estimated token count:', estimateTokenCount(totalContent));
        } else {
            console.log('System Prompt for API:', systemPromptForApi);
            console.log('User Prompt for API:', userPromptForApi);
            console.log('Estimated token count:', estimateTokenCount(systemPromptForApi + (userPromptForApi || '')));
        }

        let rawContent;
        if (useMainAPI) { // Using Main API
            try {
                // If it's step-by-step summary, systemPromptForApi is already the message array
                // Pass the array as the first arg and null/empty as the second for multi-message format
                // Otherwise, pass the separate system and user prompts for normal refresh
                rawContent = await handleMainAPIRequest(
                    systemPromptForApi,
                    null,
                    isSilentMode
                );
                if (rawContent === 'suspended') {
                    EDITOR.info('操作已取消 (主API)');
                    return 'suspended';
                }
            } catch (error) {
                console.error('主API請求錯誤:', error);
                EDITOR.error('主API請求錯誤: ' , error.message, error);
                return 'error';
            }
        } else { // Using Custom API
            try {
                rawContent = await handleCustomAPIRequest(systemPromptForApi, userPromptForApi, true, isSilentMode);
                if (rawContent === 'suspended') {
                    EDITOR.info('操作已取消 (自定義API)');
                    return 'suspended';
                }
            } catch (error) {
                EDITOR.error('自定義API請求錯誤: ' , error.message, error);
                return 'error';
            }
        }

        if (typeof rawContent !== 'string' || !rawContent.trim()) {
            EDITOR.error('API響應內容無效或為空。');
            return 'error';
        }

        // **核心修復**: 使用與常規填表完全一致的 getTableEditTag 函數來提取指令
        const { matches } = getTableEditTag(rawContent);

        if (!matches || matches.length === 0) {
            EDITOR.info("AI未返回任何有效的<tableEdit>操作指令，表格內容未發生變化。");
            return 'success';
        }

        try {
            // 將提取到的、未經修改的原始指令數組傳遞給執行器
            executeTableEditActions(matches, referencePiece)
        } catch (e) {
            EDITOR.error("執行表格操作指令時出錯: ", e.message, e);
            console.error("錯誤原文: ", matches.join('\n'));
        }
        USER.saveChat()
        BASE.refreshContextView();
        updateSystemMessageTableStatus();
        EDITOR.success('獨立填表完成！');
        return 'success';

    } catch (error) {
        console.error('執行增量更新時出錯:', error);
        EDITOR.error(`執行增量更新失敗`, error.message, error);
        console.log('[Memory Enhancement Plugin] Error context:', {
            timestamp: new Date().toISOString(),
            error: error.message,
            stack: error.stack,
        });
        return 'error';
    }
}
