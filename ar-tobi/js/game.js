// js/game.js
class GameManager {
    constructor() {
        this.state = 'idle'; // idle, countdown, playing, gameover
        this.score = 0;
        this.combo = 1;
        this.maxCombo = 1;
        this.ropeAngle = 0;
        this.ropeSpeed = 0.08;
        this.jumpWindow = 0.25; // ジャンプ許容範囲（ラジアン）
        this.failCount = 0;
        this.maxFails = 3;
        
        // 縄の位置（ロボット座標）
        this.robotPositions = [
            { x: -1.5, y: 0, z: 0 }, // 左
            { x: 1.5, y: 0, z: 0 },  // 右
            { x: 0, y: 0, z: -2 }    // 奥（リーダー）
        ];
        
        this.floorPosition = null;
        this.gameStarted = false;
        
        // プレイヤー状態
        this.playerState = 'ground'; // ground, jumping
        this.isJumping = false;
        this.jumpStartTime = 0;
        this.invincibleTime = 0; // 無敵時間
        
        // ゲームモード
        this.gameMode = 'rope'; // 'rope' or 'fireball'
        
        // 火の玉管理
        this.fireballs = [];
        this.fireballSpeed = 0.15;
        this.fireballSpawnRate = 60; // フレーム間隔
        this.fireballTimer = 0;
    }
    
    init() {
        this.setupEventListeners();
        Utils.log("ゲームマネージャー初期化完了");
        
        // デフォルトモード設定
        this.gameMode = 'rope';
        
        // UI 初期表示
        const btnStart = document.getElementById('btn-start');
        const modeSelect = document.getElementById('mode-select');
        const btnModeRope = document.getElementById('btn-mode-rope');
        const btnModeFireball = document.getElementById('btn-mode-fireball');
        
        if (btnStart) {
            btnStart.classList.add('visible');
        }
        if (modeSelect) {
            modeSelect.classList.add('visible');
        }
        if (btnModeRope) btnModeRope.classList.add('selected');
        if (btnModeFireball) btnModeFireball.classList.remove('selected');
        
        Utils.log("UI 初期化完了");
    }
    
    setupEventListeners() {
        // スタートボタン
        const btnStart = document.getElementById('btn-start');
        Utils.log("スタートボタン検索:", btnStart ? "見つかった" : "未発見");
        
        if (btnStart) {
            btnStart.addEventListener('click', () => {
                Utils.log("スタートボタンクリック！");
                this.startGame();
            });
            btnStart.addEventListener('touchstart', (e) => {
                e.preventDefault();
                Utils.log("スタートボタンタッチ！");
                this.startGame();
            });
        }
        
        // 床検出
        window.addEventListener('floorDetected', (e) => {
            this.onFloorDetected(e.detail.plane);
        });
        
        // ジャンプ完了
        window.addEventListener('jumpComplete', (e) => {
            this.onJumpDetected(e.detail);
        });
        
        // 姿勢更新
        window.addEventListener('poseUpdate', (e) => {
            this.onPoseUpdate(e.detail.keypoints);
        });
        
        // ゲーム準備完了
        window.addEventListener('gameReady', () => {
            Utils.log("ゲーム準備完了");
        });
    }
    
    onFloorDetected(plane) {
        // 床の位置を設定
        this.floorPosition = plane || { x: 0, y: 0, z: 0 };
        
        document.getElementById('message').textContent = 'スタートボタンを押してね';
        this.state = 'idle';
        
        // スタートボタン表示
        const btnStart = document.getElementById('btn-start');
        if (btnStart) {
            btnStart.classList.remove('hidden');
            btnStart.textContent = '▶️ スタート';
            btnStart.style.display = 'block';
        }
        
        Utils.log("床検出完了、スタートボタン表示");
        
        // イベント発火（描画用）
        window.dispatchEvent(new CustomEvent('gameReady', {
            detail: { floor: this.floorPosition }
        }));
    }
    
    startGame(mode = 'rope') {
        if (this.state === 'playing') return; // 既にプレイ中は無視
        
        // ゲームオーバー状態からは即時リスタート
        if (this.state === 'gameover') {
            this.reset();
        }
        
        // ゲームモード設定
        this.gameMode = mode;
        
        this.state = 'countdown';
        this.score = 0;
        this.combo = 1;
        this.maxCombo = 1;
        this.failCount = 0;
        this.ropeAngle = 0;
        this.ropeSpeed = 0.1;
        this.fireballs = [];
        this.fireballTimer = 0;
        
        this.updateUI();
        
        // スタートボタンを非表示
        const btnStart = document.getElementById('btn-start');
        const modeSelect = document.getElementById('mode-select');
        if (btnStart) {
            btnStart.classList.remove('visible');
        }
        if (modeSelect) {
            modeSelect.classList.remove('visible');
        }
        
        // カウントダウン
        let count = 3;
        const messageEl = document.getElementById('message');
        messageEl.textContent = count;
        
        const countdown = setInterval(() => {
            count--;
            if (count > 0) {
                messageEl.textContent = count;
            } else if (count === 0) {
                messageEl.textContent = 'GO!';
            } else {
                clearInterval(countdown);
                this.state = 'playing';
                messageEl.textContent = mode === 'rope' ? '' : '左右に避けて！';
                this.gameStarted = true;
                this.gameLoop();
            }
        }, 800);
    }
    
    setGameMode(mode) {
        this.gameMode = mode;
        Utils.log("ゲームモード変更:", mode);
    }
    
    gameLoop() {
        if (this.state !== 'playing') return;
        
        if (this.gameMode === 'rope') {
            // 縄の角度更新
            this.ropeAngle += this.ropeSpeed;
            
            // 難易度上昇（スコアに応じて速度アップ）
            const baseSpeed = 0.1;
            const speedBonus = Math.min(0.05, this.score / 10000);
            this.ropeSpeed = baseSpeed + speedBonus;
            
            // イベント発火（描画用）
            window.dispatchEvent(new CustomEvent('ropeUpdate', {
                detail: { angle: this.ropeAngle }
            }));
        } else if (this.gameMode === 'fireball') {
            // 火の玉ゲームモード
            this.updateFireballs();
        }
        
        requestAnimationFrame(() => this.gameLoop());
    }
    
    updateFireballs() {
        // 火の玉生成
        this.fireballTimer++;
        if (this.fireballTimer >= this.fireballSpawnRate) {
            this.fireballTimer = 0;
            this.spawnFireball();
        }
        
        // 火の玉更新
        for (let i = this.fireballs.length - 1; i >= 0; i--) {
            const fb = this.fireballs[i];
            fb.z -= this.fireballSpeed;
            
            // プレイヤーに到達したかチェック
            if (fb.z < 1.0 && fb.z > 0.5) {
                // プレイヤーの X 位置と衝突判定
                const playerX = this.playerAvatarX || 0;
                const hitDistance = Math.abs(fb.x - playerX);
                
                if (hitDistance < 0.5 && !this.isJumping) {
                    // 被弾！
                    this.onHitByFireball(fb);
                    this.fireballs.splice(i, 1);
                    continue;
                }
            }
            
            // 画面外に出たら削除
            if (fb.z < -2) {
                // 成功して避けた
                this.score += 10 * this.combo;
                this.combo++;
                if (this.combo > this.maxCombo) this.maxCombo = this.combo;
                this.updateUI();
                
                window.dispatchEvent(new CustomEvent('dodgeFireball', {
                    detail: { score: 10 * this.combo, combo: this.combo }
                }));
                
                this.fireballs.splice(i, 1);
            }
        }
        
        // 描画用イベント
        window.dispatchEvent(new CustomEvent('fireballsUpdate', {
            detail: { fireballs: this.fireballs }
        }));
    }
    
    spawnFireball() {
        // ランダムな位置に火の玉を生成
        const x = (Math.random() - 0.5) * 4; // -2 〜 2
        const y = Math.random() * 1.5 + 0.3; // 0.3 〜 1.8
        const z = -10; // 奥から
        
        // ランダムな色
        const colors = [0xff0000, 0xff6600, 0xffcc00, 0xcc00ff, 0x00ccff];
        const color = colors[Math.floor(Math.random() * colors.length)];
        
        this.fireballs.push({
            x, y, z,
            color,
            radius: 0.3
        });
        
        Utils.log("火の玉生成:", { x, y, z });
    }
    
    setPlayerPosition(x) {
        this.playerAvatarX = x;
    }
    
    onJumpDetected(jumpData) {
        if (this.state !== 'playing') return;
        
        // ジャンプ状態に設定
        this.isJumping = true;
        this.jumpStartTime = Date.now();
        this.playerState = 'jumping';
        
        // 縄の現在位置をチェック
        const ropePhase = Math.sin(this.ropeAngle % (Math.PI * 2)); // -1(上) 〜 1(下)
        
        // 縄が下の位置にある（危険ゾーン）
        const isRopeLow = ropePhase > 0.5;
        
        // ジャンプタイミング判定
        if (isRopeLow && Math.abs(ropePhase) < 0.8) {
            // 成功！縄を避けられた
            const jumpScore = 100 * this.combo;
            this.score += jumpScore;
            this.combo++;
            
            if (this.combo > this.maxCombo) {
                this.maxCombo = this.combo;
            }
            
            this.updateUI();
            
            // 成功エフェクト要求
            window.dispatchEvent(new CustomEvent('successJump', {
                detail: { score: jumpScore, combo: this.combo }
            }));
            
            Utils.log(`ジャンプ成功！スコア：${jumpScore}, コンボ：${this.combo}`);
        } else if (isRopeLow && !jumpData.fallback && !jumpData.fromPose) {
            // 失敗：縄に当たった！
            this.onHitByRope();
        }
        
        // ジャンプ終了処理
        setTimeout(() => {
            this.isJumping = false;
            this.playerState = 'ground';
        }, 500);
    }
    
    onHitByRope() {
        // 縄に衝突！
        Utils.log("縄に衝突！");
        
        // 無敵時間中はダメージなし
        if (Date.now() < this.invincibleTime) {
            return;
        }
        
        this.combo = 1;
        this.failCount++;
        
        this.updateUI();
        
        // 被弾エフェクト
        window.dispatchEvent(new CustomEvent('hitByRope', {
            detail: { failCount: this.failCount }
        }));
        
        // 無敵時間を設定（1 秒）
        this.invincibleTime = Date.now() + 1000;
        
        Utils.log(`被弾！失敗回数：${this.failCount}/${this.maxFails}`);
        
        // 3 回失敗でゲームオーバー
        if (this.failCount >= this.maxFails) {
            this.gameOver();
        }
    }
    
    onHitByFireball(fireball) {
        // 火の玉に衝突！
        Utils.log("火の玉に衝突！", fireball);
        
        // 無敵時間中はダメージなし
        if (Date.now() < this.invincibleTime) {
            return;
        }
        
        this.combo = 1;
        this.failCount++;
        
        this.updateUI();
        
        // 被弾エフェクト
        window.dispatchEvent(new CustomEvent('hitByFireball', {
            detail: { 
                failCount: this.failCount,
                position: { x: fireball.x, y: fireball.y, z: fireball.z }
            }
        }));
        
        // 無敵時間を設定（1 秒）
        this.invincibleTime = Date.now() + 1000;
        
        Utils.log(`被弾！失敗回数：${this.failCount}/${this.maxFails}`);
        
        // 3 回失敗でゲームオーバー
        if (this.failCount >= this.maxFails) {
            this.gameOver();
        }
    }
    
    onPoseUpdate(keypoints) {
        if (!keypoints) return;
        
        // 手を振るジェスチャーは不要（ボタンでスタート）
    }
    
    onFail() {
        this.combo = 1;
        this.failCount++;
        
        this.updateUI();
        
        // 失敗エフェクト
        window.dispatchEvent(new CustomEvent('failJump', {
            detail: { failCount: this.failCount }
        }));
        
        Utils.log(`ジャンプ失敗！失敗回数：${this.failCount}/${this.maxFails}`);
        
        // 3 回失敗でゲームオーバー
        if (this.failCount >= this.maxFails) {
            this.gameOver();
        }
    }
    
    gameOver() {
        this.state = 'gameover';
        this.gameStarted = false;
        
        const messageEl = document.getElementById('message');
        messageEl.textContent = `ゲームオーバー！スコア：${this.score}`;
        messageEl.style.background = 'rgba(255,100,0,0.8)';
        
        // スタートボタンを再表示
        const btnStart = document.getElementById('btn-start');
        if (btnStart) {
            btnStart.classList.remove('hidden');
            btnStart.textContent = '🔄 リトライ';
            btnStart.classList.add('playing');
        }
        
        // ゲームオーバーイベント
        window.dispatchEvent(new CustomEvent('gameOver', {
            detail: { score: this.score, maxCombo: this.maxCombo }
        }));
        
        // 3 秒後にリセット
        setTimeout(() => {
            this.state = 'idle';
            messageEl.textContent = 'スタートボタンを押してね';
            messageEl.style.background = 'rgba(0,0,0,0.7)';
            this.failCount = 0;
            this.gameStarted = false;
            this.invincibleTime = 0;
            this.updateUI();
            
            // ボタンを元に戻す
            if (btnStart) {
                btnStart.textContent = '▶️ スタート';
                btnStart.classList.remove('playing');
            }
        }, 3000);
    }
    
    updateUI() {
        document.getElementById('score').textContent = this.score;
        document.getElementById('combo').textContent = `x${this.combo}`;
        
        // 残機表示更新
        const hearts = '❤️'.repeat(Math.max(0, this.maxFails - this.failCount)) + 
                       '💔'.repeat(this.failCount);
        document.getElementById('lives').textContent = hearts;
    }
    
    reset() {
        this.state = 'idle';
        this.score = 0;
        this.combo = 1;
        this.ropeAngle = 0;
        this.failCount = 0;
        this.invincibleTime = 0;
        this.fireballs = [];
        this.gameMode = 'rope';
        
        // スタートボタンを元に戻す
        const btnStart = document.getElementById('btn-start');
        const modeSelect = document.getElementById('mode-select');
        if (btnStart) {
            btnStart.classList.add('visible');
            btnStart.textContent = '▶️ スタート';
            btnStart.classList.remove('playing');
        }
        if (modeSelect) {
            modeSelect.classList.add('visible');
        }
        
        this.updateUI();
        document.getElementById('message').textContent = 'スタートボタンを押してね';
    }
}

// グローバルインスタンス
const gameManager = new GameManager();
window.gameManager = gameManager;
