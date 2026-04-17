// main.js - コンボ表示・ハイスコア・スマホ対応版

class MainApp {
    constructor() {
        this.difficulty = 1;
        this.gameEngine = null;
        this.inputManager = null;
        this.rafId = null;
        this.lastTime = 0;
        this.highScore = parseInt(localStorage.getItem('chemifall_highscore') || '0');
        
        this.cacheDOM();
        this.bindEvents();
    }

    cacheDOM() {
        this.screens = {
            title: document.getElementById('title-screen'),
            game: document.getElementById('game-screen'),
            result: document.getElementById('result-screen')
        };
        
        this.ui = {
            timeFill: document.getElementById('time-fill'),
            timeText: document.getElementById('time-text'),
            scoreText: document.getElementById('score-text'),
            toastContainer: document.getElementById('toast-container'),
            finalScore: document.getElementById('final-score'),
            highScore: document.getElementById('high-score'),
            newRecord: document.getElementById('new-record'),
            persistentRecipeList: document.getElementById('persistent-recipe-list'),
            countdownOverlay: document.getElementById('countdown-overlay'),
            countdownNumber: document.getElementById('countdown-number')
        };
        
        this.boardElement = document.getElementById('game-board');
    }

    bindEvents() {
        document.querySelectorAll('.btn-difficulty').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.difficulty = parseInt(e.target.dataset.diff);
                this.startGame();
            });
        });

        document.getElementById('btn-retry').addEventListener('click', () => {
            this.startGame();
        });

        document.getElementById('btn-back-title').addEventListener('click', () => {
            this.showScreen('title');
        });
    }

    initPersistentRecipe() {
        if (!this.gameEngine) return;
        const formulas = this.gameEngine.chemistry.getAllFormulas();
        const text = formulas.map(f => f.target).join('  ·  ');
        this.ui.persistentRecipeList.textContent = text;
    }

    showScreen(screenName) {
        Object.values(this.screens).forEach(el => el.classList.remove('active'));
        this.screens[screenName].classList.add('active');
    }

    startGame() {
        this.showScreen('game');
        this.ui.toastContainer.innerHTML = '';
        
        if (!this.gameEngine) {
            this.gameEngine = new GameEngine(this.boardElement);
            this.inputManager = new InputManager(this.gameEngine);
            window.mainApp = this;
        }
        
        this._showCountdown(() => {
            this.gameEngine.init(this.difficulty);
            this.initPersistentRecipe();
            this.updateScore(0);
            
            this.lastTime = performance.now();
            this.rafId = requestAnimationFrame((now) => this.loop(now));
        });
    }

    _showCountdown(callback) {
        const overlay = this.ui.countdownOverlay;
        const numEl = this.ui.countdownNumber;
        overlay.classList.remove('hidden');
        
        const steps = ['3', '2', '1', 'GO!'];
        let i = 0;
        
        const showNext = () => {
            if (i >= steps.length) {
                overlay.classList.add('hidden');
                callback();
                return;
            }
            numEl.textContent = steps[i];
            numEl.style.animation = 'none';
            numEl.offsetHeight;
            numEl.style.animation = '';
            i++;
            setTimeout(showNext, 700);
        };
        showNext();
    }

    endGame() {
        cancelAnimationFrame(this.rafId);
        this.gameEngine.gameState = 'gameover';
        
        const score = this.gameEngine.score;
        this.ui.finalScore.textContent = score;
        
        // ハイスコア判定
        const isNewRecord = score > this.highScore;
        if (isNewRecord) {
            this.highScore = score;
            localStorage.setItem('chemifall_highscore', String(score));
        }
        this.ui.highScore.textContent = this.highScore;
        
        if (isNewRecord && score > 0) {
            this.ui.newRecord.classList.remove('hidden');
        } else {
            this.ui.newRecord.classList.add('hidden');
        }
        
        this.showScreen('result');
    }

    updateScore(score) {
        this.ui.scoreText.textContent = score;
    }

    // 加点ポップアップ表示
    showScorePopup(points, x, y) {
        const popup = document.createElement('div');
        popup.className = 'score-popup';
        popup.textContent = `+${points}`;
        popup.style.left = `${x}px`;
        popup.style.top = `${y}px`;
        this.boardElement.appendChild(popup);
        setTimeout(() => { if (popup.parentNode) popup.remove(); }, 800);
    }

    // コンボエフェクト
    showCombo(combo) {
        if (combo < 2) return;
        const comboEl = document.createElement('div');
        comboEl.className = 'combo-text';
        comboEl.textContent = `${combo} COMBO!`;
        
        const colors = ['#86efac', '#22d3ee', '#a78bfa', '#f472b6', '#fbbf24'];
        comboEl.style.color = colors[Math.min(combo - 2, colors.length - 1)];
        
        this.boardElement.appendChild(comboEl);
        setTimeout(() => { if (comboEl.parentNode) comboEl.remove(); }, 1000);
    }

    // パーティクルエフェクト
    spawnParticles(x, y, color) {
        const count = 8;
        for (let i = 0; i < count; i++) {
            const p = document.createElement('div');
            p.className = 'particle';
            p.style.left = `${x}px`;
            p.style.top = `${y}px`;
            p.style.background = color;
            
            const angle = (Math.PI * 2 / count) * i + (Math.random() * 0.5);
            const dist = 25 + Math.random() * 35;
            p.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
            p.style.setProperty('--ty', `${Math.sin(angle) * dist}px`);
            
            this.boardElement.appendChild(p);
            setTimeout(() => { if (p.parentNode) p.remove(); }, 600);
        }
    }

    showToast(message) {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = message;
        this.ui.toastContainer.appendChild(toast);
        setTimeout(() => { if (toast.parentNode) toast.remove(); }, 2500);
    }

    loop(now) {
        const dt = now - this.lastTime;
        this.lastTime = now;

        if (this.gameEngine.gameState !== 'gameover') {
            this.gameEngine.timeRemaining -= dt / 1000;
            if (this.gameEngine.timeRemaining <= 0) {
                this.gameEngine.timeRemaining = 0;
                this.endGame();
                return;
            }

            this.ui.timeText.textContent = Math.ceil(this.gameEngine.timeRemaining);
            const timePercent = (this.gameEngine.timeRemaining / 60) * 100;
            this.ui.timeFill.style.width = `${timePercent}%`;
            
            if (this.gameEngine.timeRemaining < 10) {
                this.ui.timeFill.classList.add('warning');
            } else {
                this.ui.timeFill.classList.remove('warning');
            }

            this.gameEngine.update(dt);
            this.rafId = requestAnimationFrame((n) => this.loop(n));
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new MainApp();
});
