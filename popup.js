// QQ 空间日记备份工具 - Popup 界面逻辑
document.addEventListener('DOMContentLoaded', function() {
    const btnExtract = document.getElementById('btnExtract');
    const btnBatchDownload = document.getElementById('btnBatchDownload');
    const btnRefresh = document.getElementById('btnRefresh');
    const statusIcon = document.getElementById('statusIcon');
    const statusTitle = document.getElementById('statusTitle');
    const statusMessage = document.getElementById('statusMessage');
    const currentQQ = document.getElementById('currentQQ');
    const diaryCount = document.getElementById('diaryCount');
    const resultSection = document.getElementById('resultSection');
    const resultList = document.getElementById('resultList');

    let extractedDiaries = [];

    // 更新状态显示
    function updateStatus(icon, title, message, type = 'info') {
        statusIcon.textContent = icon;
        statusTitle.textContent = title;
        statusMessage.textContent = message;
        
        const statusCard = document.querySelector('.status-card');
        statusCard.className = `status-card status-${type}`;
    }

    // 获取当前标签页
    async function getCurrentTab() {
        return new Promise((resolve) => {
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                resolve(tabs[0]);
            });
        });
    }

    // 发送消息到 content script
    async function sendMessageToContent(action, data = null) {
        try {
            const tab = await getCurrentTab();
            
            return new Promise((resolve, reject) => {
                chrome.tabs.sendMessage(tab.id, { action, data }, (response) => {
                    if (chrome.runtime.lastError) {
                        reject(new Error('无法连接到页面，请刷新页面后重试'));
                    } else {
                        resolve(response);
                    }
                });
            });
        } catch (error) {
            throw error;
        }
    }

    // 刷新状态
    async function refreshStatus() {
        try {
            const status = await sendMessageToContent('getStatus');
            currentQQ.textContent = status.currentQQ || '-';
            diaryCount.textContent = status.diaryCount;
            extractedDiaries = status.diaries || [];
            
            btnBatchDownload.disabled = status.diaryCount === 0;
            
            if (status.currentQQ) {
                updateStatus('✅', '已连接', `当前 QQ: ${status.currentQQ}`, 'success');
            } else {
                updateStatus('⏳', '等待操作', '请前往 QQ 空间页面', 'info');
            }
        } catch (error) {
            updateStatus('⚠️', '未连接', '请刷新 QQ 空间页面', 'warning');
            currentQQ.textContent = '-';
            diaryCount.textContent = '0';
        }
    }

    // 开始提取
    async function startExtraction() {
        try {
            updateStatus('⏳', '正在提取', '请稍候...', 'info');
            btnExtract.disabled = true;

            const response = await sendMessageToContent('startExtraction');

            if (response.success) {
                if (response.type === 'list') {
                    extractedDiaries = response.data;
                    updateStatus('✅', '提取成功', response.message, 'success');
                    diaryCount.textContent = extractedDiaries.length;
                    btnBatchDownload.disabled = false;
                    
                    // 显示结果列表
                    showResults(response.data);
                } else if (response.type === 'single') {
                    updateStatus('✅', '导出成功', `已保存：${response.filename}`, 'success');
                }
            } else {
                updateStatus('❌', '提取失败', response.message, 'error');
            }
        } catch (error) {
            updateStatus('❌', '错误', error.message, 'error');
        } finally {
            btnExtract.disabled = false;
        }
    }

    // 批量下载
    async function batchDownload() {
        if (extractedDiaries.length === 0) {
            updateStatus('⚠️', '提示', '请先提取日记列表', 'warning');
            return;
        }

        try {
            updateStatus('⏳', '批量下载中', `正在处理 ${extractedDiaries.length} 篇日记`, 'info');
            btnBatchDownload.disabled = true;

            const response = await sendMessageToContent('batchDownload');

            if (response.success) {
                updateStatus('✅', '批量下载', response.message, 'success');
                showResults(response.data);
            } else {
                updateStatus('❌', '下载失败', response.message, 'error');
            }
        } catch (error) {
            updateStatus('❌', '错误', error.message, 'error');
        } finally {
            btnBatchDownload.disabled = false;
        }
    }

    // 显示结果
    function showResults(data) {
        if (!data || data.length === 0) {
            resultSection.style.display = 'none';
            return;
        }

        resultSection.style.display = 'block';
        resultList.innerHTML = '';

        data.forEach((item, index) => {
            const div = document.createElement('div');
            div.className = 'result-item';
            
            if (item.status === 'pending') {
                div.innerHTML = `
                    <span class="result-icon">⏳</span>
                    <span class="result-title">${index + 1}. ${item.title}</span>
                    <span class="result-status">待处理</span>
                `;
            } else if (item.status === 'error') {
                div.innerHTML = `
                    <span class="result-icon">❌</span>
                    <span class="result-title">${index + 1}. ${item.title}</span>
                    <span class="result-status error">失败</span>
                `;
            } else {
                div.innerHTML = `
                    <span class="result-icon">✅</span>
                    <span class="result-title">${index + 1}. ${item.title}</span>
                    <span class="result-status success">成功</span>
                `;
            }
            
            resultList.appendChild(div);
        });
    }

    // 事件监听
    btnExtract.addEventListener('click', startExtraction);
    btnBatchDownload.addEventListener('click', batchDownload);
    btnRefresh.addEventListener('click', refreshStatus);

    // 初始化
    refreshStatus();
});
