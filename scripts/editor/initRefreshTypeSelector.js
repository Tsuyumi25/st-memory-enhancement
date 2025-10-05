import {profile_prompts} from "../../data/profile_prompts.js";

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
                switch(value.type) {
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