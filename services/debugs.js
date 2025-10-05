import { SYSTEM, USER} from "../core/manager.js";

// /**______________________請注意不要把填寫後的API密鑰上傳了______________________*/
// /**
//  * 僅用於測試，請注意不要把填寫後的API密鑰上傳了
//  * @type {{model_name: string, api_url: string, api_key: string, max_tokens: number, temperature: number, system_prompt: string}}
//  */
// const testConfig = {
//     api_url: "",
//     api_key: "",
//     model_name: "gemini-2.0-flash",
//     system_prompt: "你是一個專業的翻譯助手",
//     temperature: 0.7,
//     max_tokens: 2000,
// };

export async function rollbackVersion() {
    // 彈出確認
    if (confirm("初始化2.0表格數據？該操作無法回退！（將銷燬當前對話的所有新表數據，清空所有新表格模板，用於模擬回退上一版本，該功能僅用於調試。）")) {
        USER.tableBaseSetting.updateIndex = 3
        delete USER.getSettings().table_database_templates
        delete USER.getContext().chatMetadata.sheets

        const context_chat = USER.getContext().chat
        if (context_chat) {
            for (let piece of context_chat) {
                delete piece.hash_sheets
                delete piece.two_step_links
                delete piece.two_step_waiting
            }
        }

        USER.saveSettings()
        USER.saveChat();
        console.log("已清除表格數據: ", USER.getSettings(), USER.getContext().chatMetadata, USER.getChatPiece())
        return true
    } else {
        console.log("用戶取消了清除操作")
        return false
    }
}

/**______________________請注意不要把填寫後的API密鑰上傳了______________________*/
export function functionToBeRegistered() {
    SYSTEM.f(rollbackVersion, "回退上一版本")
    // SYSTEM.f(()=>{
    //     let sourceData = {}
    //     const s = BASE.sheetsData.context
    //     console.log(s, s[0])
    //     console.log(s[0].cellHistory[0])
    //     console.log(s[0].cellHistory[0].data.description)
    // }, "打印表格源")
    // SYSTEM.f(()=>{
    //     EDITOR.info("測試信息")
    // }, "測試信息")
    // SYSTEM.f(async ()=>{
    //     EDITOR.confirm(
    //         '執行操作?',
    //         '取消',
    //         '確認'
    //     ).then((r)=>{
    //         console.log(r)
    //     })
    // }, "測試confirm")
    // // 測試非流式API調用
    // SYSTEM.f(async () => {
    //     const llmService = new LLMApiService(testConfig);
    //
    //     try {
    //         console.log("正在測試 API 連接(非流式模式)...");
    //
    //         // 測試連接
    //         const testResponse = await llmService.testConnection();
    //         console.log("API 連接測試成功(非流式模式)!", testResponse);
    //
    //         // 測試翻譯
    //         console.log("正在測試翻譯功能(非流式模式)...");
    //         const testText = "This is a test sentence to check if the translation service is working properly.";
    //         const translation = await llmService.callLLM(testText);
    //
    //         console.log(`翻譯測試成功(非流式模式)! 原文: ${testText}, 譯文: ${translation}`);
    //     } catch (error) {
    //         console.log("API 測試失敗(非流式模式):", error.message);
    //         console.error(error);
    //     }
    // }, "llmApi非流式");
    //
    // // 測試流式API調用
    // SYSTEM.f(async () => {
    //     const llmService = new LLMApiService(testConfig);
    //
    //     try {
    //         console.log("正在測試 API 連接(流式模式)...");
    //
    //         // 測試連接(流式模式下仍然使用非流式測試)
    //         const testResponse = await llmService.testConnection();
    //         console.log("API 連接測試成功(流式模式)!", testResponse);
    //
    //         // 測試翻譯(流式模式)
    //         console.log("正在測試翻譯功能(流式模式)...");
    //         const testText = "Abstract. Most 3D Gaussian Splatting (3D-GS) based methods for urban\n" +
    //             "scenes initialize 3D Gaussians directly with 3D LiDAR points, which\n" +
    //             "not only underutilizes LiDAR data capabilities but also overlooks the\n" +
    //             "potential advantages of fusing LiDAR with camera data. In this paper,\n" +
    //             "we design a novel tightly coupled LiDAR-Camera Gaussian Splatting\n" +
    //             "(TCLC-GS) to fully leverage the combined strengths of both LiDAR\n" +
    //             "and camera sensors, enabling rapid, high-quality 3D reconstruction and\n" +
    //             "novel view RGB/depth synthesis. TCLC-GS designs a hybrid explicit\n" +
    //             "(colorized 3D mesh) and implicit (hierarchical octree feature) 3D representation\n" +
    //             "derived from LiDAR-camera data, to enrich the properties of\n" +
    //             "3D Gaussians for splatting. 3D Gaussian’s properties are not only initialized\n" +
    //             "in alignment with the 3D mesh which provides more completed 3D\n" +
    //             "shape and color information, but are also endowed with broader contextual\n" +
    //             "information through retrieved octree implicit features. During the\n" +
    //             "Gaussian Splatting optimization process, the 3D mesh offers dense depth\n" +
    //             "information as supervision, which enhances the training process by learning\n" +
    //             "of a robust geometry. Comprehensive evaluations conducted on the\n" +
    //             "Waymo Open Dataset and nuScenes Dataset validate our method’s stateof-\n" +
    //             "the-art (SOTA) performance. Utilizing a single NVIDIA RTX 3090 Ti,\n" +
    //             "our method demonstrates fast training and achieves real-time RGB and\n" +
    //             "depth rendering at 90 FPS in resolution of 1920×1280 (Waymo), and\n" +
    //             "120 FPS in resolution of 1600×900 (nuScenes) in urban scenarios.";
    //
    //         // 流式回調函數
    //         let fullResponse = "";
    //         const streamCallback = (chunk) => {
    //             fullResponse += chunk;
    //             console.log(fullResponse);
    //         };
    //
    //         console.log("開始流式傳輸...");
    //         const translation = await llmService.callLLM(testText, streamCallback);
    //
    //         console.log("\n流式傳輸完成!");
    //         console.log(`完整譯文: ${translation}`);
    //     } catch (error) {
    //         console.log("API 測試失敗(流式模式):", error.message);
    //         console.error(error);
    //     }
    // }, "llmApi流式");
    //
    // // 測試流式API調用
    // SYSTEM.f(async () => {
    //     console.log(getRequestHeaders())
    // }, "secrets測試");
}
