// QQ 空间日记备份工具 - 后台脚本
// 处理扩展程序的全局事件和消息

// 安装时初始化
chrome.runtime.onInstalled.addListener(() => {
    console.log('QQ 空间日记备份工具已安装');
    
    // 设置默认存储
    chrome.storage.local.set({
        lastBackupDate: null,
        totalBackedUp: 0,
        settings: {
            downloadImages: true,
            requestDelay: 1000,
            outputFormat: 'markdown'
        }
    });
});

// 监听来自 content script 或 popup 的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('后台收到消息:', request);

    switch (request.action) {
        case 'saveDiary':
            // 保存日记到存储（可选功能）
            saveDiaryToLocal(request.data).then(result => {
                sendResponse(result);
            });
            return true;

        case 'getSettings':
            chrome.storage.local.get('settings', result => {
                sendResponse(result.settings);
            });
            return true;

        case 'updateSettings':
            chrome.storage.local.get('settings', result => {
                const newSettings = { ...result.settings, ...request.settings };
                chrome.storage.local.set({ settings: newSettings }, () => {
                    sendResponse({ success: true });
                });
            });
            return true;

        default:
            sendResponse({ success: false, message: '未知操作' });
    }
});

// 保存到本地存储的辅助函数
async function saveDiaryToLocal(diary) {
    try {
        return new Promise((resolve, reject) => {
            chrome.storage.local.get(['diaries'], result => {
                const diaries = result.diaries || [];
                diaries.push({
                    ...diary,
                    backupTime: new Date().toISOString()
                });
                
                chrome.storage.local.set({ diaries }, () => {
                    resolve({ success: true, message: '日记已保存' });
                });
            });
        });
    } catch (error) {
        return { success: false, message: error.message };
    }
}
