// formManager.js
import { BASE } from '../core/manager.js';
import { PopupMenu } from './popupMenu.js';

class Form {
    constructor(formConfig, initialData, updateCallback) {
        this.formConfig = formConfig;
        // 創建數據副本
        this.formData = { ...initialData };
        this.eventHandlers = {}; // 用於存儲外部傳入的事件處理函數
        this.updateCallback = updateCallback; // 用於實時更新外部數據的回調函數
    }

    /**
     * 註冊事件處理函數
     * @param {string} eventName - 事件名稱，例如按鈕的 id 或 action
     * @param {function} handler - 事件處理函數
     */
    on(eventName, handler) {
        this.eventHandlers[eventName] = handler;
    }


    /**
     * 渲染表單 HTML 字符串
     * @returns {string} - 表單 HTML 字符串
     */
    renderForm() {
        const config = this.formConfig;

        if (!config) {
            return `<div>未知的表單配置，無法生成編輯內容。</div>`;
        }

        // 構建表單 HTML 字符串
        let contentHTML = `
            <div class="wide100p padding5 dataBankAttachments">
                <h2 class="marginBot5"><span>${config.formTitle}</span></h2>
                <div>${config.formDescription}</div>
                <div class="dataTable_tablePrompt_list">
        `;

        // 遍歷字段配置生成表單項
        for (const field of config.fields) {
            field.id = field.id || field.dataKey; // 如果沒有指定 id，則使用 dataKey 作為 id
            if (field.type === 'button') {
                contentHTML += `
                    <div class="form-buttons">
                        <i class="menu_button menu_button_icon ${field.iconClass}" id="${field.id}">
                            <a>${field.text}</a>
                        </i>
                    </div>
                `;
            } else {
                if (field.type === 'checkbox') {
                    contentHTML += `
                        <div class="checkbox-container" style="display: flex; align-items: center; margin-bottom: 10px;">
                            <input type="checkbox" id="${field.id}" data-key="${field.dataKey}">
                            <label for="${field.id}" style="margin-left: 5px;">${field.label}</label>
                        </div>
                    `;
                } else if (field.type === 'number') {
                    contentHTML += `
                        <div class="number-container" style="display: flex; align-items: center; margin-bottom: 10px;">
                            <label for="${field.id}" style="margin-right: 5px;">${field.label}</label>
                            <input type="number" id="${field.id}" class="text_pole wideMax100px margin0">
                        </div>
                    `;
                } else if (field.type === 'label') {
                    contentHTML += `
                        <div class="number-container" style="display: flex; align-items: center; margin-bottom: 10px;">
                            <label for="${field.id}" style="margin-right: 5px;">${field.label}</label>
                            <div>${field.text}</div>
                        </div>
                    `;
                } else {
                    contentHTML += `
                    <label>${field.label}</label>
                `;
                    if (field.description) {
                        contentHTML += `<small> ${field.description}</small>`;
                    }
                    if (field.type === 'text') {
                        contentHTML += `<input type="text" id="${field.id}" class="margin0 text_pole" style=" margin-bottom: 20px;"/>`;
                    } else if (field.type === 'textarea') {
                        contentHTML += `<textarea id="${field.id}" class="wide100p" rows="${field.rows || 2}"></textarea>`;
                    } else if (field.type === 'select') {
                        contentHTML += `
                        <select id="${field.id}">`;
                        if (Array.isArray(field.options)) {
                            field.options.forEach(option => {
                                contentHTML += `<option value="${option.value}">${option.text || option.value || option}</option>`;
                            });
                        }
                        contentHTML += `
                        </select>
                    `;
                    }
                }
            }
        }


        contentHTML += `
                </div>
            </div>
        `;

        const self = this; // 緩存 this 上下文，以便在 setTimeout 中使用

        // 添加事件監聽器 和 初始化彈窗內容
        setTimeout(() => { // 確保 DOM 元素已渲染
            for (const field of config.fields) {
                const inputElement = document.getElementById(field.id);
                if (!inputElement) continue; // 元素可能不存在

                if (field.type === 'button') {
                    // 為按鈕添加點擊事件
                    inputElement.addEventListener('click', () => {
                        if (field.event && typeof field.event === 'string' && self.eventHandlers[field.event]) {
                            self.eventHandlers[field.event](self.formData); // 執行外部傳入的事件處理函數，並傳遞 formData
                        } else if (field.event && typeof field.event === 'function') {
                            field.event(self.formData); // 或者直接執行配置中的函數 (如果 event 是函數)
                        }
                    });
                } else {
                    // 初始化值，從 formData 中讀取
                    if (self.formData[field.dataKey] !== undefined) {
                        if (field.type === 'checkbox') {
                            inputElement.checked = self.formData[field.dataKey] === true;
                        } else {
                            inputElement.value = self.formData[field.dataKey] || '';
                        }
                    }

                    // 添加事件監聽器，修改 formData
                    if (field.type === 'checkbox') {
                        inputElement.addEventListener('change', (e) => {
                            const newValue = e.target.checked;
                            self.formData[field.dataKey] = newValue;
                            if (self.updateCallback && typeof self.updateCallback === 'function') {
                                self.updateCallback(field.dataKey, newValue);
                            }
                        });
                    } else {
                        inputElement.addEventListener('input', (e) => {
                            const newValue = e.target.value;
                            self.formData[field.dataKey] = newValue;
                            if (self.updateCallback && typeof self.updateCallback === 'function') {
                                self.updateCallback(field.dataKey, newValue);
                            }

                            // 新增：## 自動完成功能
                            if (field.type === 'textarea' && e.target.value.slice(-2) === '##') {
                                const popupMenu = new PopupMenu();
                                const sheets = BASE.getChatSheets();

                                if (sheets.length > 0) {
                                    sheets.forEach(sheet => {
                                        popupMenu.add(`${sheet.name}`, () => {
                                            const currentValue = e.target.value;
                                            const newValue = currentValue.substring(0, currentValue.length - 2) + `##${sheet.name}:`;
                                            e.target.value = newValue;
                                            self.formData[field.dataKey] = newValue;
                                            e.target.focus();
                                        });
                                    });
                                } else {
                                    popupMenu.add('沒有可用的表格', () => {});
                                }
                                
                                const rect = e.target.getBoundingClientRect();
                                popupMenu.show(rect.left, rect.bottom);
                            }
                        });
                    }
                }
            }
        }, 0);

        return contentHTML;
    }

    /**
     * 獲取表單修改後的數據副本
     * @returns {object} - 修改後的數據副本
     */
    result() {
        return this.formData;
    }
}

export { Form };
