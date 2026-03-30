// popup.js

document.addEventListener('DOMContentLoaded', async () => {
  const btnExtract = document.getElementById('btnExtract')
  const btnBatchDownload = document.getElementById('btnBatchDownload')
  const btnRefresh = document.getElementById('btnRefresh')
  const statusIcon = document.getElementById('statusIcon')
  const statusTitle = document.getElementById('statusTitle')
  const statusMessage = document.getElementById('statusMessage')
  const currentQQEl = document.getElementById('currentQQ')
  const diaryCountEl = document.getElementById('diaryCount')
  const resultSection = document.getElementById('resultSection')
  const resultList = document.getElementById('resultList')

  let progressInterval = null
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

  // 初始化：从 URL 提取 QQ 号
  const qqMatch = tab?.url?.match(/qzone\.qq\.com\/(\d+)/)
  if (qqMatch) currentQQEl.textContent = qqMatch[1]

  // 恢复上次提取数量
  const { extractedCount } = await chrome.storage.local.get('extractedCount')
  if (extractedCount) {
    diaryCountEl.textContent = extractedCount
    btnBatchDownload.disabled = false
  }

  function setStatus(icon, title, message, cardClass) {
    statusIcon.textContent = icon
    statusTitle.textContent = title
    statusMessage.textContent = message
    const card = document.querySelector('.status-card')
    card.className = 'status-card' + (cardClass ? ' ' + cardClass : '')
  }

  function stopPolling() {
    if (progressInterval) {
      clearInterval(progressInterval)
      progressInterval = null
    }
  }

  function startProgressPolling() {
    stopPolling()
    progressInterval = setInterval(async () => {
      const { batchProgress: p } = await chrome.storage.local.get('batchProgress')
      if (!p) return
      if (p.running) {
        const detail = p.pageTotal > 0 ? `第${p.page}页 (${p.pageCurrent}/${p.pageTotal}): ${p.title}` : p.title
        setStatus('⚙️', '正在备份...', detail, 'status-info')
      } else {
        stopPolling()
        setStatus('✅', '备份完成', `成功 ${p.success} 篇，失败 ${p.fail} 篇`, 'status-success')
        btnBatchDownload.disabled = false
        btnExtract.disabled = false
      }
    }, 800)
  }

  // 1. 扫描列表
  btnExtract.addEventListener('click', () => {
    setStatus('⏳', '扫描中...', '正在识别日记列表', '')
    chrome.tabs.sendMessage(tab.id, { action: 'startExtraction' }, response => {
      if (chrome.runtime.lastError || !response || !response.success) {
        setStatus('❌', '未找到日记', '请确保已进入日志频道', 'status-warning')
        return
      }
      const diaries = response.data
      diaryCountEl.textContent = diaries.length
      chrome.storage.local.set({ extractedCount: diaries.length })
      setStatus('✅', '识别成功', `共找到 ${diaries.length} 篇日记`, 'status-success')
      btnBatchDownload.disabled = false

      // 展示日记标题列表
      resultList.innerHTML = diaries.map(d => `<div class="result-item">${d.title}</div>`).join('')
      resultSection.style.display = 'block'
    })
  })

  // 2. 批量下载
  btnBatchDownload.addEventListener('click', async () => {
    setStatus('⚙️', '准备中...', '自动抓取中，请勿操作页面', 'status-info')
    btnBatchDownload.disabled = true
    btnExtract.disabled = true
    await chrome.storage.local.set({
      batchProgress: { running: true, page: 1, pageCurrent: 0, pageTotal: 0, title: '准备中...', success: 0, fail: 0 }
    })
    chrome.tabs.sendMessage(tab.id, { action: 'batchDownload' })
    startProgressPolling()
  })

  // 3. 刷新状态（重置所有）
  btnRefresh.addEventListener('click', async () => {
    stopPolling()
    await chrome.storage.local.remove(['extractedCount', 'batchProgress'])
    diaryCountEl.textContent = '0'
    resultSection.style.display = 'none'
    resultList.innerHTML = ''
    btnBatchDownload.disabled = true
    btnExtract.disabled = false
    currentQQEl.textContent = '-'
    const [freshTab] = await chrome.tabs.query({ active: true, currentWindow: true })
    const freshMatch = freshTab?.url?.match(/qzone\.qq\.com\/(\d+)/)
    if (freshMatch) currentQQEl.textContent = freshMatch[1]
    setStatus('⏳', '等待操作', '请前往 QQ 空间页面', '')
  })
})