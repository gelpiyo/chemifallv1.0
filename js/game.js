// game.js - ドラッグ中ピース一時停止版 + 着地バウンス

class GameEngine {
    constructor(boardElement) {
        this.boardElement = boardElement;
        
        this.cols = 6;
        this.rows = 12;
        this.blockSize = 40;
        
        this.grid = [];
        this.activePiece = null;
        this.gameState = 'idle';
        
        this.difficulty = 1;
        this.score = 0;
        this.timeRemaining = 60.0;
        this.combo = 0;
        
        this.chemistry = new ChemistryEngine();
        this.idCounter = 0;

        this.dropTimer = 0;
        this.dropInterval = 1000;

        this._processingChain = false;
        this._isDragging = false;
        this._draggedGridPos = null; // ドラッグ中ブロックのグリッド座標
    }

    init(difficulty) {
        this.difficulty = difficulty;
        
        const appWidth = document.getElementById('app').clientWidth;
        const boardContainer = this.boardElement.parentElement;
        const availableHeight = boardContainer.clientHeight - 10;
        const availableWidth = appWidth - 16;
        
        const sizeByWidth = Math.floor(availableWidth / this.cols);
        const sizeByHeight = Math.floor(availableHeight / this.rows);
        this.blockSize = Math.min(sizeByWidth, sizeByHeight, 55);
        
        this.boardElement.style.width = `${this.blockSize * this.cols}px`;
        this.boardElement.style.height = `${this.blockSize * this.rows}px`;
        
        this.grid = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
        this.boardElement.innerHTML = '';
        this.activePiece = null;
        this.score = 0;
        this.timeRemaining = 60.0;
        this.combo = 0;
        this.dropTimer = 0;
        this._processingChain = false;
        this._isDragging = false;
        this._draggedGridPos = null;
        
        this.dropInterval = 1200 - (this.difficulty * 250);
        
        // 初期ブロック生成（下4段）
        for (let y = this.rows - 4; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                if (Math.random() < 0.8) {
                    const elem = this.chemistry.getRandomElement();
                    const blockObj = this._createBlock(elem);
                    this._snapBlock(blockObj, x, y);
                    this.grid[y][x] = blockObj;
                }
            }
        }
        
        this._clearInitialMatches();
        this.gameState = 'falling';
        this.spawnPiece();
    }

    _clearInitialMatches() {
        let safety = 50;
        while (safety-- > 0) {
            const match = this.chemistry.findMatch(this.grid, this.rows, this.cols);
            if (!match) break;
            match.blocks.forEach(b => {
                if (this.grid[b.y] && this.grid[b.y][b.x]) {
                    this.grid[b.y][b.x].element.remove();
                    this.grid[b.y][b.x] = null;
                }
            });
            this._gravitySync();
        }
    }

    // ============================================================
    // DOM操作の基本関数
    // ============================================================

    _createBlock(elem) {
        const div = document.createElement('div');
        div.className = 'block';
        div.style.width = `${this.blockSize}px`;
        div.style.height = `${this.blockSize}px`;
        div.style.fontSize = `${Math.max(this.blockSize * 0.35, 10)}px`;
        div.style.setProperty('--idle-delay', String(Math.floor(Math.random() * 30)));
        div.dataset.elem = elem;
        div.textContent = elem;
        const id = `b_${this.idCounter++}`;
        div.id = id;
        this.boardElement.appendChild(div);
        return { id, elem, element: div };
    }

    _snapBlock(blockObj, x, y) {
        blockObj.element.style.left = `${x * this.blockSize}px`;
        blockObj.element.style.top = `${y * this.blockSize}px`;
        blockObj.element.classList.remove('falling');
    }

    // 着地バウンスアニメーション
    _bounceBlock(blockObj) {
        blockObj.element.classList.add('landing');
        setTimeout(() => blockObj.element.classList.remove('landing'), 300);
    }

    // ============================================================
    // 同期重力
    // ============================================================

    _gravitySync() {
        for (let x = 0; x < this.cols; x++) {
            for (let y = this.rows - 2; y >= 0; y--) {
                if (this.grid[y][x] !== null) {
                    let ny = y;
                    while (ny + 1 < this.rows && this.grid[ny + 1][x] === null) ny++;
                    if (ny !== y) {
                        this.grid[ny][x] = this.grid[y][x];
                        this.grid[y][x] = null;
                        this._snapBlock(this.grid[ny][x], x, ny);
                    }
                }
            }
        }
    }

    // ============================================================
    // 落下ピース
    // ============================================================

    spawnPiece() {
        const sx = Math.floor(this.cols / 2) - 1;
        if (this.grid[0][sx] || this.grid[1][sx]) {
            this.gameState = 'gameover';
            if (window.mainApp) window.mainApp.endGame();
            return;
        }

        this.activePiece = {
            x: sx, y: 0, orientation: 0,
            blocks: [
                this._createBlock(this.chemistry.getRandomElement()),
                this._createBlock(this.chemistry.getRandomElement())
            ]
        };
        this.activePiece.blocks[0].element.classList.add('falling');
        this.activePiece.blocks[1].element.classList.add('falling');
        
        this.dropTimer = 0;
        this.gameState = 'falling';
        this._updatePieceVisual();
    }

    _getPieceCoords() {
        if (!this.activePiece) return [];
        const { x, y, orientation } = this.activePiece;
        const offsets = [
            [{ dx: 0, dy: 0 }, { dx: 0, dy: 1 }],
            [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }],
            [{ dx: 0, dy: 1 }, { dx: 0, dy: 0 }],
            [{ dx: 1, dy: 0 }, { dx: 0, dy: 0 }],
        ];
        const off = offsets[orientation];
        return [
            { x: x + off[0].dx, y: y + off[0].dy, block: this.activePiece.blocks[0] },
            { x: x + off[1].dx, y: y + off[1].dy, block: this.activePiece.blocks[1] }
        ];
    }

    _updatePieceVisual() {
        if (!this.activePiece) return;
        this._getPieceCoords().forEach(c => {
            c.block.element.style.left = `${c.x * this.blockSize}px`;
            c.block.element.style.top = `${c.y * this.blockSize}px`;
        });
    }

    _canPlace(testX, testY, testO) {
        const offsets = [
            [{ dx: 0, dy: 0 }, { dx: 0, dy: 1 }],
            [{ dx: 0, dy: 0 }, { dx: 1, dy: 0 }],
            [{ dx: 0, dy: 1 }, { dx: 0, dy: 0 }],
            [{ dx: 1, dy: 0 }, { dx: 0, dy: 0 }],
        ];
        const off = offsets[testO];
        const positions = [
            { x: testX + off[0].dx, y: testY + off[0].dy },
            { x: testX + off[1].dx, y: testY + off[1].dy }
        ];
        for (const p of positions) {
            if (p.x < 0 || p.x >= this.cols || p.y >= this.rows) return false;
            if (p.y >= 0 && this.grid[p.y][p.x] !== null) {
                // ★ドラッグ中のブロックは衝突判定から除外★
                // （指で動かしているブロックにピースがぶつかって止まるのを防ぐ）
                if (this._isDragging && this._draggedGridPos &&
                    p.x === this._draggedGridPos.col && p.y === this._draggedGridPos.row) {
                    continue;
                }
                return false;
            }
        }
        return true;
    }

    moveLeft() {
        if (this.gameState !== 'falling' || !this.activePiece) return;
        if (this._canPlace(this.activePiece.x - 1, this.activePiece.y, this.activePiece.orientation)) {
            this.activePiece.x--;
            this._updatePieceVisual();
        }
    }

    moveRight() {
        if (this.gameState !== 'falling' || !this.activePiece) return;
        if (this._canPlace(this.activePiece.x + 1, this.activePiece.y, this.activePiece.orientation)) {
            this.activePiece.x++;
            this._updatePieceVisual();
        }
    }

    rotate() {
        if (this.gameState !== 'falling' || !this.activePiece) return;
        const nextO = (this.activePiece.orientation + 1) % 4;
        if (this._canPlace(this.activePiece.x, this.activePiece.y, nextO)) {
            this.activePiece.orientation = nextO;
        } else if (this._canPlace(this.activePiece.x - 1, this.activePiece.y, nextO)) {
            this.activePiece.x--; this.activePiece.orientation = nextO;
        } else if (this._canPlace(this.activePiece.x + 1, this.activePiece.y, nextO)) {
            this.activePiece.x++; this.activePiece.orientation = nextO;
        }
        this._updatePieceVisual();
    }

    hardDrop() {
        if (this.gameState !== 'falling' || !this.activePiece) return;
        while (this._canPlace(this.activePiece.x, this.activePiece.y + 1, this.activePiece.orientation)) {
            this.activePiece.y++;
        }
        this._updatePieceVisual();
        this._lockPiece();
    }

    _lockPiece() {
        if (!this.activePiece) return;
        
        let coords = this._getPieceCoords();
        // 下から順に積むため、Y座標の降順でソート
        coords.sort((a, b) => b.y - a.y);
        
        coords.forEach(c => {
            let cx = c.x;
            let cy = c.y;
            
            // 既に何かが存在するか、配列外なら上へさかのぼって空きを探す
            while (cy >= 0 && (cy >= this.rows || this.grid[cy][cx] !== null)) {
                cy--;
            }
            
            if (cy >= 0 && cx >= 0 && cx < this.cols) {
                this.grid[cy][cx] = c.block;
                c.block.element.style.top = `${cy * this.blockSize}px`; // 実際の配置位置に補正
                c.block.element.classList.remove('falling');
                this._bounceBlock(c.block);
            } else {
                // 画面外にはみ出たブロックは削除する（ゲームオーバー）
                c.block.element.remove();
            }
        });
        
        this.activePiece = null;
        this.combo = 0;
        this._startChain();
    }

    // ============================================================
    // 重力→マッチチェーン
    // ============================================================

    _startChain() {
        if (this._processingChain) return;
        this._processingChain = true;
        this.gameState = 'gravity';
        this._chainGravity();
    }

    _chainGravity() {
        let moved = false;
        for (let x = 0; x < this.cols; x++) {
            for (let y = this.rows - 2; y >= 0; y--) {
                if (this.grid[y][x] !== null) {
                    let ny = y;
                    while (ny + 1 < this.rows && this.grid[ny + 1][x] === null) ny++;
                    if (ny !== y) {
                        this.grid[ny][x] = this.grid[y][x];
                        this.grid[y][x] = null;
                        this._snapBlock(this.grid[ny][x], x, ny);
                        // 落ちたブロックにバウンス
                        this._bounceBlock(this.grid[ny][x]);
                        moved = true;
                    }
                }
            }
        }
        if (moved) {
            setTimeout(() => this._chainGravity(), 100);
        } else {
            this._chainMatch();
        }
    }

    _chainMatch() {
        this.gameState = 'matching';
        const match = this.chemistry.findMatch(this.grid, this.rows, this.cols);
        
        if (match) {
            this.combo++;
            const points = 100 * this.combo * this.difficulty;
            this.score += points;
            
            if (window.mainApp) {
                window.mainApp.updateScore(this.score);
                window.mainApp.showToast(`【${match.formula.target}】${match.formula.trivia}`);
                window.mainApp.showCombo(this.combo);
                
                const centerBlock = match.blocks[0];
                const px = centerBlock.x * this.blockSize + this.blockSize / 2;
                const py = centerBlock.y * this.blockSize;
                window.mainApp.showScorePopup(points, px, py);
            }

            const toRemove = [];
            match.blocks.forEach(b => {
                const obj = this.grid[b.y][b.x];
                if (obj) {
                    obj.element.classList.add('matching');
                    toRemove.push(obj.element);
                    this.grid[b.y][b.x] = null;
                    
                    if (window.mainApp) {
                        const cx = b.x * this.blockSize + this.blockSize / 2;
                        const cy = b.y * this.blockSize + this.blockSize / 2;
                        const style = getComputedStyle(obj.element);
                        const color = style.boxShadow.match(/rgba?\([^)]+\)/)?.[0] || '#fff';
                        window.mainApp.spawnParticles(cx, cy, color);
                    }
                }
            });

            setTimeout(() => {
                toRemove.forEach(el => { if (el.parentNode) el.remove(); });
                this.gameState = 'gravity';
                this._chainGravity();
            }, 500);
        } else {
            this._processingChain = false;
            this.combo = 0;
            // ドラッグ中はスポーンしない
            if (this._isDragging) {
                this.gameState = 'falling';
                return;
            }
            // ピースがまだ落下中ならスポーンしない（上書き防止）
            if (this.activePiece) {
                this.gameState = 'falling';
                return;
            }
            if (this.gameState !== 'gameover') {
                this.spawnPiece();
            }
        }
    }

    // ============================================================
    // P&Dドラッグ中の即時重力
    // ============================================================

    applyGravityDuringDrag(excludeCol, excludeRow) {
        for (let x = 0; x < this.cols; x++) {
            for (let y = this.rows - 2; y >= 0; y--) {
                if (this.grid[y][x] !== null) {
                    if (x === excludeCol && y === excludeRow) continue;
                    let ny = y;
                    while (ny + 1 < this.rows && this.grid[ny + 1][x] === null) ny++;
                    if (ny !== y) {
                        this.grid[ny][x] = this.grid[y][x];
                        this.grid[y][x] = null;
                        this._snapBlock(this.grid[ny][x], x, ny);
                    }
                }
            }
        }
    }

    // ドラッグ終了時
    onDragEnd() {
        this._isDragging = false;
        // 重力→マッチチェーン（これが完了するとspawnPieceされる）
        this._startChain();
    }

    // ============================================================
    // メインループ
    // ============================================================

    update(dt) {
        // ★核心★ ピースはgameStateに関係なく常に自然落下する
        // （gameover時のみ停止）
        if (this.activePiece && this.gameState !== 'gameover') {
            this.dropTimer += dt;
            if (this.dropTimer >= this.dropInterval) {
                this.dropTimer = 0;
                if (this._canPlace(this.activePiece.x, this.activePiece.y + 1, this.activePiece.orientation)) {
                    this.activePiece.y++;
                    this._updatePieceVisual();
                } else {
                    // ピースを盤面に配置（重複セル回避）
                    let coords = this._getPieceCoords();
                    coords.sort((a, b) => b.y - a.y);
                    
                    coords.forEach(c => {
                        let cx = c.x;
                        let cy = c.y;
                        
                        while (cy >= 0 && (cy >= this.rows || this.grid[cy][cx] !== null)) {
                            cy--;
                        }
                        
                        if (cy >= 0 && cx >= 0 && cx < this.cols) {
                            this.grid[cy][cx] = c.block;
                            c.block.element.style.top = `${cy * this.blockSize}px`;
                            c.block.element.classList.remove('falling');
                            this._bounceBlock(c.block);
                        } else {
                            c.block.element.remove();
                        }
                    });
                    this.activePiece = null;
                    
                    if (this._isDragging) {
                        // ドラッグ中：ロックだけ。チェーンはドラッグ終了時に実行
                    } else if (this._processingChain) {
                        // チェーン処理中：ロックだけ。進行中のチェーンが処理する
                    } else {
                        // 通常時：チェーン開始
                        this.combo = 0;
                        this._startChain();
                    }
                }
            }
        }
    }
}
