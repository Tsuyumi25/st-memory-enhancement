import {BASE, EDITOR, USER} from "../../core/manager.js";
import {updateSystemMessageTableStatus} from "../renderer/tablePushToChat.js";

export async function customSheetsStylePopup() {
    const customStyleEditor = `
<div class="column-editor">
    <div class="popup-content">
        自定義推送至對話的表格的包裹樣式，支持HTML與CSS，使用$0表示表格整體的插入位置
    </div>
    <div class="column-editor-body">
        <textarea id="customStyleEditor" class="column-editor-textarea" rows="30" placeholder="請輸入自定義樣式"></textarea>
    </div>
</div>
`
    const customStylePopup = new EDITOR.Popup(customStyleEditor, EDITOR.POPUP_TYPE.CONFIRM, '', { large: true, okButton: "應用修改", cancelButton: "取消" });
    const styleContainer = $(customStylePopup.dlg)[0];
    const resultDataContainer = styleContainer.querySelector("#customStyleEditor");
    resultDataContainer.style.display = "flex";
    resultDataContainer.style.flexDirection = "column";
    resultDataContainer.style.flexGrow = "1";
    resultDataContainer.style.width = "100%";
    resultDataContainer.style.height = "100%";

    // 獲取resultDataContainer中的resultData
    let resultData = USER.tableBaseSetting.to_chat_container;
    // 如果沒有resultData，則使用默認值
    if (!resultData) {
        resultData = `<div class="table-container"><div class="table-content">$0</div></div>`;
    }
    // 設置resultDataContainer的值
    resultDataContainer.value = resultData;

    await customStylePopup.show();
    if (customStylePopup.result) {
        USER.tableBaseSetting.to_chat_container = resultDataContainer.value;
        updateSystemMessageTableStatus()
    }
    // console.log(resultDataContainer.value)
}
