import {DERIVED, EDITOR, SYSTEM, USER} from "../../core/manager.js";
import {getChatSheetsView} from "../editor/chatSheetsDataView.js";
import {getEditView, updateTableContainerPosition} from "../editor/tableTemplateEditView.js";

// 全局變量定義 (保持不變)
let tableDrawer = null;
let tableDrawerIcon = null;
let tableDrawerContent = null;
let appHeaderTableContainer = null;
let databaseButton = null;
let editorButton = null;
let settingButton = null;
let inlineDrawerHeaderContent = null;
let tableDrawerContentHeader = null;

let tableViewDom = null;
let tableEditDom = null;
let settingContainer = null;

// 新增：緩存內容容器的 jQuery 對象
let databaseContentDiv = null;
let editorContentDiv = null;
let settingContentDiv = null;

const timeOut = 200;
const easing = 'easeInOutCubic';

let isEventListenersBound = false;
let currentActiveButton = null; // Track currently active button

/**
 * 更新按鈕選中狀態 (保持不變)
 * @param {jQuery} selectedButton 當前選中的按鈕
 */
function updateButtonStates(selectedButton) {
    if (currentActiveButton && currentActiveButton.is(selectedButton)) {
        return false;
    }
    databaseButton.css('opacity', '0.5');
    editorButton.css('opacity', '0.5');
    settingButton.css('opacity', '0.5');
    selectedButton.css('opacity', '1');
    currentActiveButton = selectedButton;
    return true;
}

/**
 * 初始化應用頭部表格抽屜 (只調用一次)
 */
export async function initAppHeaderTableDrawer() {
    if (isEventListenersBound) {
        return;
    }

    // DOM 元素選擇 (只執行一次)
    tableDrawer = $('#table_database_settings_drawer');
    tableDrawerIcon = $('#table_drawer_icon');
    tableDrawerContent = $('#table_drawer_content');
    appHeaderTableContainer = $('#app_header_table_container');
    databaseButton = $('#database_button');
    editorButton = $('#editor_button');
    settingButton = $('#setting_button');
    inlineDrawerHeaderContent = $('#inline_drawer_header_content');
    tableDrawerContentHeader = $('#table_drawer_content_header');

    // DOM 修改 (只執行一次)
    $('.fa-panorama').removeClass('fa-panorama').addClass('fa-image');
    $('.fa-user-cog').removeClass('fa-user-cog').addClass('fa-user');

    // 異步獲取內容 (只執行一次)
    if (tableViewDom === null) {
        tableViewDom = await getChatSheetsView(-1);
    }
    if (tableEditDom === null) {
        tableEditDom = $(`<div style=""></div>`);
        tableEditDom.append(await getEditView(-1));
    }
    if (settingContainer === null) {
        const header = $(`<div></div>`).append($(`<div style="margin: 10px 0;"></div>`).append(inlineDrawerHeaderContent));
        settingContainer = header.append($('.memory_enhancement_container').find('#memory_enhancement_settings_inline_drawer_content'));
    }

    // 創建容器 div 並將內容包裹起來 (只執行一次)
    // **** 修改點：創建時就緩存 jQuery 對象 ****
    databaseContentDiv = $(`<div id="database-content" style="width: 100%; height: 100%; overflow: hidden;"></div>`).append(tableViewDom);
    editorContentDiv = $(`<div id="editor-content" style="width: 100%; height: 100%; display: none; overflow: hidden;"></div>`).append(tableEditDom);
    settingContentDiv = $(`<div id="setting-content" style="width: 100%; height: 100%; display: none; overflow: hidden;"></div>`).append(settingContainer);

    // 將所有內容容器添加到 appHeaderTableContainer 中 (只執行一次)
    appHeaderTableContainer.append(databaseContentDiv);
    appHeaderTableContainer.append(editorContentDiv);
    appHeaderTableContainer.append(settingContentDiv);

    // 初始化按鈕狀態 (只執行一次)
    updateButtonStates(databaseButton);

    $('#tableUpdateTag').click(function() {
        $('#extensions_details').trigger('click');
    });

    // **** 修改點：按鈕點擊事件調用新的 switchContent 函數 ****
    databaseButton.on('click', function() {
        if (updateButtonStates(databaseButton)) {
            switchContent(databaseContentDiv); // 傳入緩存的 jQuery 對象
        }
    });

    editorButton.on('click', function() {
        if (updateButtonStates(editorButton)) {
            switchContent(editorContentDiv); // 傳入緩存的 jQuery 對象
            // updateTableContainerPosition();
        }
    });

    settingButton.on('click', function() {
        if (updateButtonStates(settingButton)) {
            switchContent(settingContentDiv); // 傳入緩存的 jQuery 對象
        }
    });

    isEventListenersBound = true;

    // 移除舊版本元素 (只執行一次)
    $('.memory_enhancement_container').remove();
}

/**
 * 打開/關閉應用頭部表格抽屜 (保持不變)
 */
export async function openAppHeaderTableDrawer(target = undefined) {
    if (!isEventListenersBound) {
        await initAppHeaderTableDrawer();
    }

    // 如果目標是設置按鈕，則直接打開設置抽屜
    if (tableDrawerIcon.hasClass('closedIcon')) {
        // 關閉其他抽屜
        $('.openDrawer').not('#table_drawer_content').not('.pinnedOpen').addClass('resizing').each((_, el) => {
            EDITOR.slideToggle(el, {
                ...EDITOR.getSlideToggleOptions(),
                onAnimationEnd: function (el) {
                    el.closest('.drawer-content').classList.remove('resizing');
                },
            });
        });
        $('.openIcon').not('#table_drawer_icon').not('.drawerPinnedOpen').toggleClass('closedIcon openIcon');
        $('.openDrawer').not('#table_drawer_content').not('.pinnedOpen').toggleClass('closedDrawer openDrawer');

        // 打開當前抽屜
        tableDrawerIcon.toggleClass('closedIcon openIcon');
        tableDrawerContent.toggleClass('closedDrawer openDrawer');

        tableDrawerContent.addClass('resizing').each((_, el) => {
            EDITOR.slideToggle(el, {
                ...EDITOR.getSlideToggleOptions(),
                onAnimationEnd: function (el) {
                    el.closest('.drawer-content').classList.remove('resizing');
                },
            });
        });

        if (target) {
            // 如果目標是設置按鈕，則直接打開設置抽屜
            if (target === 'database') {
                databaseButton.trigger('click');
            } else if (target === 'setting') {
                settingButton.trigger('click');
            } else if (target === 'editor') {
                editorButton.trigger('click');
            }
        }
    } else {
        // 關閉當前抽屜
        tableDrawerIcon.toggleClass('openIcon closedIcon');
        tableDrawerContent.toggleClass('openDrawer closedDrawer');

        tableDrawerContent.addClass('resizing').each((_, el) => {
            EDITOR.slideToggle(el, {
                ...EDITOR.getSlideToggleOptions(),
                onAnimationEnd: function (el) {
                    el.closest('.drawer-content').classList.remove('resizing');
                },
            });
        });
    }
}

/**
 * **** 新增：通用的內容切換函數 ****
 * @param {jQuery} targetContent 要顯示的目標內容的 jQuery 對象
 */
async function switchContent(targetContent) {
    // **** 修改點：直接使用 :visible 偽類，或者維護一個變量記錄當前顯示的元素 ****
    // 使用 :visible 仍然需要查詢，但比查找所有子元素再過濾要好一點
    // 或者，可以引入一個變量來跟蹤當前顯示的div，避免DOM查詢
    const currentContent = appHeaderTableContainer.children(':visible');

    // 如果目標內容就是當前內容，則不執行操作 (理論上 updateButtonStates 已經處理了，但加一層保險)
    if (currentContent.is(targetContent)) {
        return;
    }

    // 停止當前正在進行的動畫 (以防用戶快速點擊)
    currentContent.stop(true, false); // 清除動畫隊列，不跳轉到動畫末尾
    targetContent.stop(true, false);  // 清除動畫隊列，不跳轉到動畫末尾

    if (currentContent.length > 0) {
        // **** 修改點：簡化動畫鏈，移除 .delay().hide(0) ****
        // slideUp 會在動畫結束後自動設置 display: none
        currentContent.slideUp({
            duration: timeOut,
            easing: easing,
            // queue: false // 如果希望動畫不排隊，可以考慮，但可能導致視覺效果重疊
        });
    }

    // 使用 slideDown 顯示目標內容
    targetContent.slideDown({
        duration: timeOut,
        easing: easing,
        // queue: false
    });
}
