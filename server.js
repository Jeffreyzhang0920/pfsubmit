const express = require('express');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');

const app = express();
const PORT = 12604;

const DATA_FILE = path.join(__dirname, 'flightPlans.json');
const FEEDBACK_FILE = path.join(__dirname, 'feedback.json'); 

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- 資料庫邏輯 ---
let flightPlans = [];
let feedbackList = []; 

if (fs.existsSync(DATA_FILE)) {
    try {
        const savedData = fs.readFileSync(DATA_FILE, 'utf8');
        flightPlans = JSON.parse(savedData);
        console.log("📂 [Database] 航班資料已從檔案恢復");
    } catch (e) {
        flightPlans = [];
    }
}

if (fs.existsSync(FEEDBACK_FILE)) {
    try {
        const savedFeedback = fs.readFileSync(FEEDBACK_FILE, 'utf8');
        feedbackList = JSON.parse(savedFeedback);
        // 🚨 防呆機制：幫舊的評價資料補上專屬 ID，以免無法刪除
        feedbackList.forEach(f => {
            if (!f.id) f.id = Math.random().toString(36).substr(2, 9);
        });
        console.log("💬 [Database] 反饋資料已從檔案恢復");
    } catch (e) {
        feedbackList = [];
    }
}

const saveToDatabase = () => { fs.writeFileSync(DATA_FILE, JSON.stringify(flightPlans, null, 2)); };
const saveFeedbackToDatabase = () => { fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(feedbackList, null, 2)); };

// --- ✈️ 航班 API 路由 ---
app.get('/api/plans', (req, res) => {
    res.status(200).json(flightPlans);
});

app.post('/api/submit', (req, res) => {
    const plan = req.body;
    plan.id = Date.now().toString(); 
    plan.squawk = '' + Math.floor(Math.random()*8) + Math.floor(Math.random()*8) + Math.floor(Math.random()*8) + Math.floor(Math.random()*8);
    plan.timestamp = new Date().toISOString(); 
    flightPlans.push(plan); 
    saveToDatabase();
    console.log(`✈️ 新計畫: ${plan.callsign}`);
    res.status(200).json({ message: "Success" });
});

app.put('/api/edit/:id', (req, res) => {
    const index = flightPlans.findIndex(p => String(p.id) === String(req.params.id));
    if (index !== -1) {
        flightPlans[index] = { ...flightPlans[index], ...req.body };
        saveToDatabase();
        res.status(200).json({ message: "Updated" });
    } else {
        res.status(404).json({ message: "Not found" });
    }
});

app.delete('/api/delete/:id', (req, res) => {
    flightPlans = flightPlans.filter(p => String(p.id) !== String(req.params.id));
    saveToDatabase();
    res.status(200).json({ message: "Deleted" });
});

app.delete('/api/delete-all', (req, res) => {
    flightPlans = [];
    saveToDatabase();
    console.log("🗑️ 資料庫已清空");
    res.status(200).json({ message: "All cleared" });
});

// --- 💬 反饋 API 路由 ---
app.post('/api/feedback', (req, res) => {
    const feedback = req.body;
    feedback.id = Date.now().toString(); 
    feedbackList.push(feedback); 
    saveFeedbackToDatabase(); 
    res.status(200).json({ message: "Feedback saved!" });
});

app.get('/api/feedback', (req, res) => {
    res.status(200).json(feedbackList);
});

app.delete('/api/feedback/:id', (req, res) => {
    feedbackList = feedbackList.filter(f => String(f.id) !== String(req.params.id));
    saveFeedbackToDatabase();
    res.status(200).json({ message: "Feedback deleted" });
});

// --- 網頁路由 ---
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/obbysukicontroller09', (req, res) => res.sendFile(path.join(__dirname, 'public', 'controller.html')));

app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ 伺服器已啟動於內部 Port: ${PORT}`);
    const cloudflared = spawn('npx', ['cloudflared', 'tunnel', '--url', `http://127.0.0.1:${PORT}`]);
    let urlFound = false;

    cloudflared.stderr.on('data', (data) => {
        const output = data.toString();
        const urlMatch = output.match(/https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/);
        if (urlMatch && !urlFound) {
            urlFound = true;
            console.log(`\n==============================================`);
            console.log(`🎉 網站架設成功！`);
            console.log(`✈️ 機師申請表: ${urlMatch[0]}/`);
            console.log(`🔒 隱密控制台: ${urlMatch[0]}/obbysukicontroller09`);
            console.log(`==============================================\n`);
        }
    });
}); 
