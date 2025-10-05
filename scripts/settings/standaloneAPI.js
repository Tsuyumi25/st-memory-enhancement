// standaloneAPI.js
import {BASE, DERIVED, EDITOR, SYSTEM, USER} from '../../core/manager.js';
import LLMApiService from "../../services/llmApi.js";
import {PopupConfirm} from "../../components/popupConfirm.js";

let loadingToast = null;
let currentApiKeyIndex = 0;// 用於記錄當前使用的API Key的索引


/**
 * 加密
 * @param {*} rawKey - 原始密鑰
 * @param {*} deviceId - 設備ID
 * @returns {string} 加密後的字符串
 */
export function encryptXor(rawKey, deviceId) {
    // 處理多個逗號分隔的API Key
    const keys = rawKey.split(',').map(k => k.trim()).filter(k => k.trim().length > 0);
    const uniqueKeys = [...new Set(keys)];
    const uniqueKeyString = uniqueKeys.join(',');

    // 如果有重複Key，返回去重數量和加密後的Key
    if (keys.length !== uniqueKeys.length) {
        return {
            encrypted: Array.from(uniqueKeyString).map((c, i) =>
                c.charCodeAt(0) ^ deviceId.charCodeAt(i % deviceId.length)
            ).map(c => c.toString(16).padStart(2, '0')).join(''),
            duplicatesRemoved: keys.length - uniqueKeys.length
        };
    }

    // 沒有重複Key時直接返回加密結果
    return Array.from(uniqueKeyString).map((c, i) =>
        c.charCodeAt(0) ^ deviceId.charCodeAt(i % deviceId.length)
    ).map(c => c.toString(16).padStart(2, '0')).join('');
}

export function processApiKey(rawKey, deviceId) {
    try {
        const keys = rawKey.split(',').map(k => k.trim()).filter(k => k.trim().length > 0);
        const invalidKeysCount = rawKey.split(',').length - keys.length; // 計算無效Key的數量
        const encryptedResult = encryptXor(rawKey, deviceId);
        const totalKeys = rawKey.split(',').length;
        const remainingKeys = totalKeys - (encryptedResult.duplicatesRemoved || 0); // 剩餘去掉無效和重複之後Key的數量

        let message = `已更新API Key，共${remainingKeys}個Key`;
        if(totalKeys - remainingKeys > 0 || invalidKeysCount > 0){
            const removedParts = [];
            if (totalKeys - remainingKeys > 0) removedParts.push(`${totalKeys - remainingKeys}個重複Key`);
            if (invalidKeysCount > 0) removedParts.push(`${invalidKeysCount}個空值`);
            message += `（已去除${removedParts.join('，')}）`;
        }
        return {
            encryptedResult,
            encrypted: encryptedResult.encrypted,
            duplicatesRemoved: encryptedResult.duplicatesRemoved,
            invalidKeysCount: invalidKeysCount,
            remainingKeys: remainingKeys,
            totalKeys: totalKeys,
            message: message,
        }
    } catch (error) {
        console.error('API Key 處理失敗:', error);
        throw error;
    }
}


/**
 * API KEY解密
 * @returns {Promise<string|null>} 解密後的API密鑰
 */
export async function getDecryptedApiKey() { // Export this function
    try {
        const encrypted = USER.IMPORTANT_USER_PRIVACY_DATA.custom_api_key;
        const deviceId = localStorage.getItem('st_device_id');
        if (!encrypted || !deviceId) return null;

        return await decryptXor(encrypted, deviceId);
    } catch (error) {
        console.error('API Key 解密失敗:', error);
        return null;
    }
}

/**
 * 解密
 * @param {string} encrypted - 加密字符串
 * @param {string} deviceId - 設備ID
 * @returns {string|null} 解密後的字符串，如果解密失敗則返回null
 */
async function decryptXor(encrypted, deviceId) {
    try {
        const bytes = encrypted.match(/.{1,2}/g).map(b =>
            parseInt(b, 16)
        );
        return String.fromCharCode(...bytes.map((b, i) =>
            b ^ deviceId.charCodeAt(i % deviceId.length)
        ));
    } catch(e) {
        console.error('解密失敗:', e);
        return null;
    }
}

async function createLoadingToast(isUseMainAPI = true, isSilent = false) {
    if (isSilent) {
        // 在靜默模式下，不顯示彈窗，直接模擬“後臺繼續”
        // 返回 false，因為 PopupConfirm 中“後臺繼續”按鈕（cancelBtn）返回 false
        return Promise.resolve(false);
    }
    loadingToast?.close()
    loadingToast = new PopupConfirm();
    return await loadingToast.show(
        isUseMainAPI
            ? '正在使用【主API】重新生成完整表格...'
            : '正在使用【自定義API】重新生成完整表格...',
        '後臺繼續',
        '中止執行',
    )
}

/**主API調用
 * @param {string|Array<object>} systemPrompt - 系統提示或消息數組
 * @param {string} [userPrompt] - 用戶提示 (如果第一個參數是消息數組，則此參數被忽略)
 * @param {boolean} [isSilent=false] - 是否以靜默模式運行，不顯示加載提示
 * @returns {Promise<string>} 生成的響應內容
 */
export async function handleMainAPIRequest(systemPrompt, userPrompt, isSilent = false) {
    let finalSystemPrompt = '';
    let finalUserPrompt = '';
    let suspended = false; // Define suspended outside the blocks

    if (Array.isArray(systemPrompt)) {
        // --- Start: Processing for array input ---
        const messages = systemPrompt; // messages is defined here now

        // Loading toast logic
        createLoadingToast(true, isSilent).then((r) => {
            if (loadingToast) loadingToast.close();
            suspended = r; // Assign to the outer suspended variable
        });

        let startTime = Date.now();
        if (loadingToast) {
            loadingToast.frameUpdate(() => {
                if (loadingToast) {
                    loadingToast.text = `正在使用【主API】(多消息)重新生成完整表格: ${((Date.now() - startTime) / 1000).toFixed(1)}秒`;
                }
            });
        }

        console.log('主API請求的多消息數組:', messages); // Log the actual array
        // Use TavernHelper.generateRaw with the array, enabling streaming

        if(!TavernHelper) throw new Error("酒館助手未安裝，總結功能依賴於酒館助手插件，請安裝後刷新");

        const response = await TavernHelper.generateRaw({
            ordered_prompts: messages, // Pass the array directly
            should_stream: true,      // Re-enable streaming
        });
        loadingToast.close();
        return suspended ? 'suspended' : response;
        // --- End: Processing for array input ---

    } else { // Correctly placed ELSE block
        // --- Start: Original logic for non-array input ---
        finalSystemPrompt = systemPrompt;
        finalUserPrompt = userPrompt;

        createLoadingToast(true, isSilent).then((r) => {
            if (loadingToast) loadingToast.close();
            suspended = r; // Assign to the outer suspended variable
        });

        let startTime = Date.now();
        if (loadingToast) {
            loadingToast.frameUpdate(() => {
                if (loadingToast) {
                    loadingToast.text = `正在使用【主API】重新生成完整表格: ${((Date.now() - startTime) / 1000).toFixed(1)}秒`;
                }
            });
        }

        // Use EDITOR.generateRaw for non-array input
        const response = await EDITOR.generateRaw(
            finalUserPrompt,
            '',
            false,
            false,
            finalSystemPrompt,
        );
        loadingToast.close();
        return suspended ? 'suspended' : response;
        // --- End: Original logic ---
    }
} // Correct closing brace for the function

/**
 * 處理 API 測試請求，包括獲取輸入、解密密鑰、調用測試函數和返回結果。
 * @param {string} apiUrl - API URL.
 * @param {string} encryptedApiKeys - 加密的 API 密鑰字符串.
 * @param {string} modelName - 模型名稱.
 * @returns {Promise<Array<{keyIndex: number, success: boolean, error?: string}>>} 測試結果數組.
 */
export async function handleApiTestRequest(apiUrl, encryptedApiKeys, modelName) {
    if (!apiUrl || !encryptedApiKeys) {
        EDITOR.error('請先填寫 API URL 和 API Key。');
        return []; // 初始驗證失敗時返回空數組
    }

    const decryptedApiKeysString = await getDecryptedApiKey(); // Use imported function
    if (!decryptedApiKeysString) {
        EDITOR.error('API Key 解密失敗或未設置！');
        return []; // 解密失敗時返回空數組
    }

    const apiKeys = decryptedApiKeysString.split(',').map(k => k.trim()).filter(k => k.length > 0);
    if (apiKeys.length === 0) {
        EDITOR.error('未找到有效的 API Key。');
        return []; // 如果找不到有效的密鑰則返回空數組
    }
    const testAll = await EDITOR.callGenericPopup(`檢測到 ${apiKeys.length} 個 API Key。\n注意：測試方式和酒館自帶的相同，將會發送一次消息（token數量很少），但如果使用的是按次計費的API請注意消費情況。`, EDITOR.POPUP_TYPE.CONFIRM, '', { okButton: "測試第一個key", cancelButton: "取消" });
    let keysToTest = [];
    if (testAll === null) return []; // 用戶取消彈窗，返回空數組

    if (testAll) {
        keysToTest = [apiKeys[0]];
        EDITOR.info(`開始測試第 ${keysToTest.length} 個 API Key...`);
    } else {
        return []; // 用戶點擊取消，返回空數組
    }
    //！！~~~保留測試多個key的功能，暫時只測試第一個key~~~！！
    try {
        // 調用測試函數
        const results = await testApiConnection(apiUrl, keysToTest, modelName);

        // 處理結果並顯示提示消息
        if (results && results.length > 0) {
            EDITOR.clear(); // 清除之前顯示的'開始測試第x個API Key...'提示
            let successCount = 0;
            let failureCount = 0;
            results.forEach(result => {
                if (result.success) {
                    successCount++;
                } else {
                    failureCount++;
                    // 記錄詳細錯誤，如果可用則使用原始密鑰索引
                    console.error(`Key ${result.keyIndex !== undefined ? result.keyIndex + 1 : '?'} 測試失敗: ${result.error}`);
                }
            });

            if (failureCount > 0) {
                EDITOR.error(`${failureCount} 個 Key 測試失敗。請檢查控制檯獲取詳細信息。`);
                EDITOR.error(`API端點: ${apiUrl}`);
                EDITOR.error(`錯誤詳情: ${results.find(r => !r.success)?.error || '未知錯誤'}`);
            }
            if (successCount > 0) {
                EDITOR.success(`${successCount} 個 Key 測試成功！`);
            }
        } else if (results) {
            // 處理testApiConnection可能返回空數組的情況(例如用戶取消)
        }

        return results; // 返回結果數組
    } catch (error) {
        EDITOR.error(`API 測試過程中發生錯誤`, error.message, error);
        console.error("API Test Error:", error);
        // 發生一般錯誤時返回一個表示所有測試密鑰失敗的數組
        return keysToTest.map((_, index) => ({
            keyIndex: apiKeys.indexOf(keysToTest[index]), // 如果需要則查找原始索引
            success: false,
            error: `測試過程中發生錯誤: ${error.message}`
        }));
    }
}

/**
 * 測試API連接
 * @param {string} apiUrl - API URL
 * @param {string[]} apiKeys - API密鑰數組
 * @param {string} modelName - 模型名稱
 * @returns {Promise<Array<{keyIndex: number, success: boolean, error?: string}>>} 測試結果數組
 */
export async function testApiConnection(apiUrl, apiKeys, modelName) {
    const results = [];
    const testPrompt = "Say 'test'"; // 測試用例

    for (let i = 0; i < apiKeys.length; i++) {
        const apiKey = apiKeys[i];
        console.log(`Testing API Key index: ${i}`);
        try {
            const llmService = new LLMApiService({
                api_url: apiUrl,
                api_key: apiKey,
                model_name: modelName || 'gpt-3.5-turbo', // 使用用戶設置的模型名稱
                system_prompt: 'You are a test assistant.',
                temperature: 0.1 // 使用用戶設置的溫度
            });

            // 調用API
            const response = await llmService.callLLM(testPrompt);

            if (response && typeof response === 'string') {
                console.log(`API Key index ${i} test successful. Response: ${response}`);
                results.push({ keyIndex: i, success: true });
            } else {
                throw new Error('Invalid or empty response received.');
            }
        } catch (error) {
            console.error(`API Key index ${i} test failed (raw error object):`, error); // Log the raw error object
            let errorMessage = 'Unknown error';
            if (error instanceof Error) {
                errorMessage = error.message;
            } else if (typeof error === 'string') {
                errorMessage = error;
            } else if (error && typeof error.toString === 'function') {
                errorMessage = error.toString();
            }
            results.push({ keyIndex: i, success: false, error: errorMessage });
        }
    }
    return results;
}

/**自定義API調用
 * @param {string|Array<object>} systemPrompt - 系統提示或消息數組
 * @param {string} [userPrompt] - 用戶提示 (如果第一個參數是消息數組，則此參數被忽略)
 * @param {boolean} [isStepByStepSummary=false] - 是否為分步總結模式，用於控制流式傳輸
 * @param {boolean} [isSilent=false] - 是否以靜默模式運行，不顯示加載提示
 * @returns {Promise<string>} 生成的響應內容
 */
export async function handleCustomAPIRequest(systemPrompt, userPrompt, isStepByStepSummary = false, isSilent = false) {
    const USER_API_URL = USER.IMPORTANT_USER_PRIVACY_DATA.custom_api_url;
    const decryptedApiKeysString = await getDecryptedApiKey(); // 獲取逗號分隔的密鑰字符串
    const USER_API_MODEL = USER.IMPORTANT_USER_PRIVACY_DATA.custom_model_name;
    // const MAX_RETRIES = USER.tableBaseSetting.custom_api_retries ?? 0; // 從設置中獲取重試次數，默認為 0
    const MAX_RETRIES = 0; // 從設置中獲取重試次數，默認為 0

    if (!USER_API_URL || !USER_API_MODEL) {
        EDITOR.error('請填寫完整的自定義API配置 (URL 和模型)');
        return;
    }

    if (!decryptedApiKeysString) {
        EDITOR.error('API key解密失敗或未設置，請檢查API key設置！');
        return;
    }

    const apiKeys = decryptedApiKeysString.split(',').map(k => k.trim()).filter(k => k.length > 0);

    if (apiKeys.length === 0) {
        EDITOR.error('未找到有效的API Key，請檢查輸入。');
        return;
    }

    let suspended = false;
    createLoadingToast(false, isSilent).then((r) => {
        if (loadingToast) loadingToast.close();
        suspended = r;
    })

    const totalKeys = apiKeys.length;
    const attempts = MAX_RETRIES === 0 ? totalKeys : Math.min(MAX_RETRIES, totalKeys);
    let lastError = null;

    for (let i = 0; i < attempts; i++) {
        if (suspended) break; // 檢查用戶是否中止了操作

        const keyIndexToTry = currentApiKeyIndex % totalKeys;
        const currentApiKey = apiKeys[keyIndexToTry];
        currentApiKeyIndex++; // 移動到下一個密鑰，用於下一次整體請求

        console.log(`嘗試使用API密鑰索引進行API調用: ${keyIndexToTry}`);
        if (loadingToast) {
            loadingToast.text = `嘗試使用第 ${keyIndexToTry + 1}/${totalKeys} 個自定義API Key...`;
        }

        try { // Outer try for the whole attempt with the current key
            const promptData = Array.isArray(systemPrompt) ? systemPrompt : userPrompt;
            let response; // Declare response variable

            // --- ALWAYS Use llmService ---
            console.log(`自定義API: 使用 llmService.callLLM (輸入類型: ${Array.isArray(promptData) ? '多消息數組' : '單條消息'})`);
            if (loadingToast) {
                loadingToast.text = `正在使用第 ${keyIndexToTry + 1}/${totalKeys} 個自定義API Key (llmService)...`;
            }

            const llmService = new LLMApiService({
                api_url: USER_API_URL,
                api_key: currentApiKey,
                model_name: USER_API_MODEL,
                // Pass empty system_prompt if promptData is array, otherwise pass the original systemPrompt string
                system_prompt: Array.isArray(promptData) ? "" : systemPrompt,
                temperature: USER.tableBaseSetting.custom_temperature,
                table_proxy_address: USER.IMPORTANT_USER_PRIVACY_DATA.table_proxy_address,
                table_proxy_key: USER.IMPORTANT_USER_PRIVACY_DATA.table_proxy_key
            });

            const streamCallback = (chunk) => {
                if (loadingToast) {
                    const modeText = isStepByStepSummary ? "(分步)" : ""; // isStepByStepSummary might be useful here still
                    loadingToast.text = `正在使用第 ${keyIndexToTry + 1} 個Key生成${modeText}: ${chunk}`;
                }
            };

            try {
                // Pass promptData (which could be string or array) to callLLM
                response = await llmService.callLLM(promptData, streamCallback);
                console.log(`請求成功 (llmService, 密鑰索引: ${keyIndexToTry}):`, response);
                loadingToast?.close();
                return suspended ? 'suspended' : response; // Success, return immediately
            } catch (llmServiceError) {
                // llmService failed, log error and continue loop
                console.error(`API調用失敗 (llmService)，密鑰索引 ${keyIndexToTry}:`, llmServiceError);
                lastError = llmServiceError;
                EDITOR.error(`使用第 ${keyIndexToTry + 1} 個 Key 調用 (llmService) 失敗: ${llmServiceError.message || '未知錯誤'}`);
                // Let the loop continue to the next key
            }
            // If code reaches here, the llmService call failed for this key

        } catch (error) { // This catch should ideally not be reached due to inner try/catch
            console.error(`處理密鑰索引 ${keyIndexToTry} 時發生意外錯誤:`, error);
            lastError = error;
            EDITOR.error(`處理第 ${keyIndexToTry + 1} 個 Key 時發生意外錯誤`, error.message || '未知錯誤', error);
        }
    }

    // 所有嘗試均失敗
    loadingToast?.close();
    if (suspended) {
        EDITOR.warning('操作已被用戶中止。');
        return 'suspended';
    }

    const errorMessage = `所有 ${attempts} 次嘗試均失敗。最後錯誤: ${lastError?.message || '未知錯誤'}`;
    EDITOR.error(errorMessage, "", lastError);
    console.error('所有API調用嘗試均失敗。', lastError);
    return `錯誤: ${errorMessage}`; // 返回一個明確的錯誤字符串

    // // 公共請求配置 (Commented out original code remains unchanged)
    // const requestConfig = {
    //     method: 'POST',
    //     headers: {
    //         'Content-Type': 'application/json',
    //         'Authorization': `Bearer ${USER_API_KEY}`
    //     },
    //     body: JSON.stringify({
    //         model: USER_API_MODEL,
    //         messages: [
    //             { role: "system", content: systemPrompt },
    //             { role: "user", content: userPrompt }
    //         ],
    //         temperature: USER.tableBaseSetting.custom_temperature
    //     })
    // };
    //
    // // 通用請求函數
    // const makeRequest = async (url) => {
    //     const response = await fetch(url, requestConfig);
    //     if (!response.ok) {
    //         const errorBody = await response.text();
    //         throw { status: response.status, message: errorBody };
    //     }
    //     return response.json();
    // };
    // let firstError;
    // try {
    //     // 第一次嘗試補全/chat/completions
    //     const modifiedUrl = new URL(USER_API_URL);
    //     modifiedUrl.pathname = modifiedUrl.pathname.replace(/\/$/, '') + '/chat/completions';
    //     const result = await makeRequest(modifiedUrl.href);
    //     if (result?.choices?.[0]?.message?.content) {
    //         console.log('請求成功:', result.choices[0].message.content)
    //         return result.choices[0].message.content;
    //     }
    // } catch (error) {
    //     firstError = error;
    // }
    //
    // try {
    //     // 第二次嘗試原始URL
    //     const result = await makeRequest(USER_API_URL);
    //     return result.choices[0].message.content;
    // } catch (secondError) {
    //     const combinedError = new Error('API請求失敗');
    //     combinedError.details = {
    //         firstAttempt: firstError?.message || '第一次請求無錯誤信息',
    //         secondAttempt: secondError.message
    //     };
    //     throw combinedError;
    // }
}

/**請求模型列表
 * @returns {Promise<void>}
 */
/**
 * 格式化API Key用於錯誤提示
 * @param {string} key - API Key
 * @returns {string} 格式化後的Key字符串
 */
function maskApiKey(key) {
    const len = key.length;
    if (len === 0) return "[空密鑰]";
    if (len <= 8) {
        const visibleCount = Math.ceil(len / 2);
        return key.substring(0, visibleCount) + '...';
    } else {
        return key.substring(0, 4) + '...' + key.substring(len - 4);
    }
}

/**請求模型列表
 * @returns {Promise<void>}
 */
export async function updateModelList() {
    const apiUrl = $('#custom_api_url').val().trim();
    const decryptedApiKeysString = await getDecryptedApiKey(); // 使用 getDecryptedApiKey 函數解密

    if (!decryptedApiKeysString) {
        EDITOR.error('API key解密失敗或未設置，請檢查API key設置！');
        return;
    }
    if (!apiUrl) {
        EDITOR.error('請輸入API URL');
        return;
    }

    const apiKeys = decryptedApiKeysString.split(',').map(k => k.trim()).filter(k => k.length > 0);

    if (apiKeys.length === 0) {
        EDITOR.error('未找到有效的API Key，請檢查輸入。');
        return;
    }

    let foundValidKey = false;
    const invalidKeysInfo = [];
    let modelCount = 0; // 用於記錄獲取到的模型數量
    const $selector = $('#model_selector');

    // 規範化URL路徑
    let modelsUrl;
    try {
        const normalizedUrl = new URL(apiUrl);
        normalizedUrl.pathname = normalizedUrl.pathname.replace(/\/$/, '') + '/models';
        modelsUrl = normalizedUrl.href;
    } catch (e) {
        EDITOR.error(`無效的API URL: ${apiUrl}`, "", e);
        console.error('URL解析失敗:', e);
        return;
    }

    for (let i = 0; i < apiKeys.length; i++) {
        const currentApiKey = apiKeys[i];
        try {
            const response = await fetch(modelsUrl, {
                headers: {
                    'Authorization': `Bearer ${currentApiKey}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                let errorMsg = `請求失敗: ${response.status}`;
                try {
                    const errorBody = await response.text();
                    errorMsg += ` - ${errorBody}`;
                } catch {}
                throw new Error(errorMsg);
            }

            const data = await response.json();

            // 只有在第一次成功獲取時才更新下拉框
            if (!foundValidKey && data?.data?.length > 0) {
                $selector.empty(); // 清空現有選項
                const customModelName = USER.IMPORTANT_USER_PRIVACY_DATA.custom_model_name;
                let hasMatchedModel = false;

                data.data.forEach(model => {
                    $selector.append($('<option>', {
                        value: model.id,
                        text: model.id
                    }));

                    // 檢查是否有模型名稱與custom_model_name匹配
                    if (model.id === customModelName) {
                        hasMatchedModel = true;
                    }
                });

                // 如果有匹配的模型，則選中它
                if (hasMatchedModel) {
                    $selector.val(customModelName);
                }

                foundValidKey = true;
                modelCount = data.data.length; // 記錄模型數量
                // 不在此處顯示成功消息，統一在最後處理
            } else if (!foundValidKey && (!data?.data || data.data.length === 0)) {
                 // 即使請求成功，但沒有模型數據，也視為一種失敗情況，記錄下來
                 throw new Error('請求成功但未返回有效模型列表');
            }
            // 如果已經找到有效key並更新了列表，後續的key只做有效性檢查，不再更新UI

        } catch (error) {
            console.error(`使用第 ${i + 1} 個 Key 獲取模型失敗:`, error);
            invalidKeysInfo.push({ index: i + 1, key: currentApiKey, error: error.message });
        }
    }

    // 處理最終結果和錯誤提示
    if (foundValidKey) {
        EDITOR.success(`成功獲取 ${modelCount} 個模型並更新列表 (共檢查 ${apiKeys.length} 個Key)`);
    } else {
        EDITOR.error('未能使用任何提供的API Key獲取模型列表');
        $selector.empty(); // 確保在所有key都無效時清空列表
        $selector.append($('<option>', { value: '', text: '未能獲取模型列表' }));
    }

    if (invalidKeysInfo.length > 0) {
        const errorDetails = invalidKeysInfo.map(item =>
            `第${item.index}個Key (${maskApiKey(item.key)}) 無效: ${item.error}`
        ).join('\n');
        EDITOR.error(`以下API Key無效:\n${errorDetails}`);
    }
}
/**
 * 估算 Token 數量
 * @param {string} text - 要估算 token 數量的文本
 * @returns {number} 估算的 token 數量
 */
export function estimateTokenCount(text) {
    // 統計中文字符數量
    let chineseCount = (text.match(/[\u4e00-\u9fff]/g) || []).length;

    // 統計英文單詞數量
    let englishWords = text.match(/\b\w+\b/g) || [];
    let englishCount = englishWords.length;

    // 估算 token 數量
    let estimatedTokenCount = chineseCount + Math.floor(englishCount * 1.2);
    return estimatedTokenCount;
}
/**
 * @description
 * - **功能**: 導出所有表格數據，方便其他插件調用。
 * - **使用場景**: 當其他插件需要訪問或處理當前插件管理的表格數據時，可以通過此函數獲取。
 * - **返回值**: 返回一個包含所有表格數據的數組，每個表格對象包含：
 *   - `name`: 表格的名稱。
 *   - `data`: 一個二維數組，表示表格的完整數據（包括表頭和所有行）。
 *
 * @returns {Array<Object<{name: string, data: Array<Array<string>>}>>}
 */
export function ext_getAllTables() {
    // 核心重構：與 ext_exportAllTablesAsJson 保持一致，確保數據源是最新的持久化狀態。
    
    // 1. 獲取最新的 piece
    const { piece } = BASE.getLastSheetsPiece();
    if (!piece || !piece.hash_sheets) {
        console.warn("[Memory Enhancement] ext_getAllTables: 未找到任何有效的表格數據。");
        return [];
    }

    // 2. 基於最新的 hash_sheets 創建/更新 Sheet 實例
    const tables = BASE.hashSheetsToSheets(piece.hash_sheets);
    if (!tables || tables.length === 0) {
        return [];
    }
    
    // 3. 遍歷最新的實例構建數據
    const allData = tables.map(table => {
        if (!table.enable) return null; // 跳過禁用的表格
        const header = table.getHeader();
        const body = table.getBody();
        const fullData = [header, ...body];

        return {
            name: table.name,
            data: fullData,
        };
    }).filter(Boolean); // 過濾掉 null (禁用的表格)

    return allData;
}

/**
 * @description
 * - **功能**: 導出所有表格為一個 JSON 對象，格式與 '範例表格.json' 類似。
 * - **使用場景**: 用於將當前所有表格的狀態和數據導出為一個單一的 JSON 文件。
 * - **返回值**: 返回一個 JSON 對象，鍵是表格的 UID，值是表格的完整配置和數據。
 *
 * @returns {Object}
 */
export function ext_exportAllTablesAsJson() {
    // 最終、最穩妥的方案：確保輸入給 JSON.stringify 的數據是純淨的。

    const { piece } = BASE.getLastSheetsPiece();
    if (!piece || !piece.hash_sheets) {
        console.warn("[Memory Enhancement] ext_exportAllTablesAsJson: 未找到任何有效的表格數據。");
        return {};
    }

    const tables = BASE.hashSheetsToSheets(piece.hash_sheets);
    if (!tables || tables.length === 0) {
        return {};
    }

    const exportData = {};
    tables.forEach(table => {
        if (!table.enable) return; // 跳過禁用的表格

        try {
            const rawContent = table.getContent(true) || [];

            // 深度清洗，確保所有單元格都是字符串類型。
            // 這是防止因 undefined、null 或其他非字符串類型導致 JSON.stringify 行為異常的關鍵。
            const sanitizedContent = rawContent.map(row =>
                Array.isArray(row) ? row.map(cell =>
                    String(cell ?? '') // 將 null 和 undefined 轉換為空字符串，其他類型強制轉換為字符串
                ) : []
            );

            exportData[table.uid] = {
                uid: table.uid,
                name: table.name,
                content: sanitizedContent
            };
        } catch (error) {
            console.error(`[Memory Enhancement] 導出表格 ${table.name} (UID: ${table.uid}) 時出錯:`, error);
        }
    });

    // 直接序列化整個清洗過的對象。
    // 如果這裡依然出錯，說明問題比預想的更復雜，但理論上這已經是JS中最標準的做法。
    try {
        // 為了避免外層宏解析失敗，我們直接返回字符串，讓宏自己去解析。
        return exportData;
    } catch (e) {
        console.error("[Memory Enhancement] 最終JSON序列化失敗:", e);
        return {}; // 發生意外時返回空對象
    }
}
