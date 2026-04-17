// input.js - 安定版

class InputManager {
    constructor(game) {
        this.game = game;
        this.boardElement = game.boardElement;
        
        this.isPointerDown = false;
        this.startX = 0;
        this.startY = 0;
        
        this.isDraggingPnd = false;
        this.draggedBlock = null; // { block, col, row }
        
        this.bindEvents();
    }

    bindEvents() {
        const board = this.boardElement;
        board.addEventListener('pointerdown', this.onPointerDown.bind(this));
        board.addEventListener('pointermove', this.onPointerMove.bind(this));
        board.addEventListener('pointerup', this.onPointerUp.bind(this));
        board.addEventListener('pointercancel', this.onPointerUp.bind(this));
        board.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    }

    getGridCoords(clientX, clientY) {
        const rect = this.boardElement.getBoundingClientRect();
        return {
            col: Math.floor((clientX - rect.left) / this.game.blockSize),
            row: Math.floor((clientY - rect.top) / this.game.blockSize)
        };
    }

    onPointerDown(e) {
        // falling 状態でのみ操作可能
        if (this.game.gameState !== 'falling') return;
        
        this.isPointerDown = true;
        this.startX = e.clientX;
        this.startY = e.clientY;
        
        const coords = this.getGridCoords(e.clientX, e.clientY);
        
        // グリッド内の配置済みブロックをタッチ → P&Dドラッグ開始
        if (coords.row >= 0 && coords.row < this.game.rows &&
            coords.col >= 0 && coords.col < this.game.cols) {
            const block = this.game.grid[coords.row][coords.col];
            if (block) {
                // ドラッグ開始
                this.game._isDragging = true;
                this.game._draggedGridPos = { col: coords.col, row: coords.row };
                this.game.gameState = 'dragging';
                this.isDraggingPnd = true;
                this.draggedBlock = { block, col: coords.col, row: coords.row };
                block.element.classList.add('dragging');
                return;
            }
        }
    }

    onPointerMove(e) {
        if (!this.isPointerDown) return;
        
        if (this.isDraggingPnd && this.draggedBlock) {
            // ===== P&Dドラッグ中 =====
            const blockEl = this.draggedBlock.block.element;
            const rectBoard = this.boardElement.getBoundingClientRect();
            
            // 指に追従（ブロック中心を指位置に）
            let moveX = e.clientX - rectBoard.left - (this.game.blockSize / 2);
            let moveY = e.clientY - rectBoard.top - (this.game.blockSize / 2);
            moveX = Math.max(0, Math.min(moveX, rectBoard.width - this.game.blockSize));
            moveY = Math.max(0, Math.min(moveY, rectBoard.height - this.game.blockSize));
            
            blockEl.style.left = `${moveX}px`;
            blockEl.style.top = `${moveY}px`;
            
            // スワップ判定：ドラッグブロック中心の最寄りグリッドセル
            const centerX = moveX + this.game.blockSize / 2;
            const centerY = moveY + this.game.blockSize / 2;
            const targetCol = Math.max(0, Math.min(Math.floor(centerX / this.game.blockSize), this.game.cols - 1));
            const targetRow = Math.max(0, Math.min(Math.floor(centerY / this.game.blockSize), this.game.rows - 1));
            
            this._doSwap(targetCol, targetRow);
            
        } else {
            // ===== 落下ブロック操作 =====
            if (this.game.gameState !== 'falling') return;
            
            const dx = e.clientX - this.startX;
            const dy = e.clientY - this.startY;
            
            if (dx > this.game.blockSize) {
                this.game.moveRight();
                this.startX = e.clientX;
            } else if (dx < -this.game.blockSize) {
                this.game.moveLeft();
                this.startX = e.clientX;
            }
            
            if (dy > this.game.blockSize * 1.5) {
                this.game.hardDrop();
                this.isPointerDown = false;
            }
        }
    }

    _doSwap(col, row) {
        if (!this.draggedBlock) return;
        const oldCol = this.draggedBlock.col;
        const oldRow = this.draggedBlock.row;
        if (oldCol === col && oldRow === row) return;
        
        const targetBlock = this.game.grid[row][col];
        
        // グリッド上でスワップ
        this.game.grid[row][col] = this.draggedBlock.block;
        this.game.grid[oldRow][oldCol] = targetBlock;
        
        // ドラッグ中ブロックの論理位置を更新
        this.draggedBlock.col = col;
        this.draggedBlock.row = row;
        
        // ゲームエンジンにドラッグ位置を通知（衝突判定除外用）
        this.game._draggedGridPos = { col, row };
        
        // 押し出された方のビジュアル更新
        if (targetBlock) {
            targetBlock.element.style.left = `${oldCol * this.game.blockSize}px`;
            targetBlock.element.style.top = `${oldRow * this.game.blockSize}px`;
        }
        // ※ドラッグ中の即時重力は廃止（上のブロックが勝手に動く問題の原因）
        // 重力はドラッグ終了時にまとめて適用される
    }

    onPointerUp(e) {
        if (!this.isPointerDown && !this.isDraggingPnd) return;
        this.isPointerDown = false;
        
        if (this.isDraggingPnd && this.draggedBlock) {
            // P&Dドラッグ終了
            this.isDraggingPnd = false;
            const block = this.draggedBlock.block;
            block.element.classList.remove('dragging');
            
            // グリッド座標にスナップ
            block.element.style.left = `${this.draggedBlock.col * this.game.blockSize}px`;
            block.element.style.top = `${this.draggedBlock.row * this.game.blockSize}px`;
            
            this.draggedBlock = null;
            
            // ドラッグ位置をリセット
            this.game._draggedGridPos = null;
            
            // 重力→マッチチェーンを起動
            this.game.onDragEnd();
            
        } else {
            // タップ → 回転
            if (!e) return;
            const dx = e.clientX - this.startX;
            const dy = e.clientY - this.startY;
            if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && this.game.gameState === 'falling') {
                this.game.rotate();
            }
        }
    }
}
