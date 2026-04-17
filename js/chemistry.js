// chemistry.js

// 網羅的なお題リスト（レベル分けなし。常に全てチェックする）
const ALL_FORMULAS = [
    { target: "H₂", elements: { "H": 2 }, trivia: "水素分子：とても軽くて燃えやすい！" },
    { target: "O₂", elements: { "O": 2 }, trivia: "酸素分子：私たちが呼吸するのに必須！" },
    { target: "N₂", elements: { "N": 2 }, trivia: "窒素分子：空気の約78%を占めるよ。" },
    { target: "Cl₂", elements: { "Cl": 2 }, trivia: "塩素分子：プールの消毒のにおいが生じる元。" },
    { target: "H₂O", elements: { "H": 2, "O": 1 }, trivia: "水：生命に不可欠な物質！" },
    { target: "CO", elements: { "C": 1, "O": 1 }, trivia: "一酸化炭素：物を不完全燃焼させると出る危険なガス。" },
    { target: "CO₂", elements: { "C": 1, "O": 2 }, trivia: "二酸化炭素：吐く息に含まれるガス。" },
    { target: "NH₃", elements: { "N": 1, "H": 3 }, trivia: "アンモニア：ツンとするにおいのガス。" },
    { target: "CH₄", elements: { "C": 1, "H": 4 }, trivia: "メタン：都市ガスの主成分！" },
    { target: "NaCl", elements: { "Na": 1, "Cl": 1 }, trivia: "塩化ナトリウム：要するに「食塩」のこと！" },
    { target: "HCl", elements: { "H": 1, "Cl": 1 }, trivia: "塩化水素：水に溶けると「塩酸」になるよ。" },
    { target: "H₂S", elements: { "H": 2, "S": 1 }, trivia: "硫化水素：温泉のまた腐ったようなにおいの元！" },
    { target: "SO₂", elements: { "S": 1, "O": 2 }, trivia: "二酸化硫黄：火山の噴火などで出るガス。" },
    { target: "MgCl₂", elements: { "Mg": 1, "Cl": 2 }, trivia: "塩化マグネシウム：豆腐を固める「にがり」の主成分！" },
    { target: "NaOH", elements: { "Na": 1, "O": 1, "H": 1 }, trivia: "水酸化ナトリウム：アルカリ性で油汚れを落とすよ。" }
];

class ChemistryEngine {
    constructor() {
        this.formulas = ALL_FORMULAS;
        
        // プールの定義。使用頻度に応じた重み付け（合計18個）
        // 高頻度: H(4), O(4) / 中頻度: C(3), N(2), Cl(2) / 低頻度: Na(1), S(1), Mg(1)
        this.pool = [
            "H", "H", "H", "H",
            "O", "O", "O", "O",
            "C", "C", "C",
            "N", "N",
            "Cl", "Cl",
            "Na", "S", "Mg"
        ];
        this.bag = [];
    }

    getAllFormulas() {
        return this.formulas;
    }

    // 8種1巡のバッグ方式
    getRandomElement() {
        if (this.bag.length === 0) {
            // プールをシャッフルして新しいバッグを作る
            this.bag = [...this.pool];
            for (let i = this.bag.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
            }
        }
        return this.bag.pop();
    }

    // 盤面を走査して、リストの「いずれか」の化学式を満たすブロック群があるかチェックする
    findMatch(grid, rows, cols) {
        let visitedGlobal = new Set();
        
        // 簡単のため、全化学式に対してそれぞれ盤面を走査する
        // 優先度：ブロック数が多い（複雑な）化学式から先に判定する
        const sortedFormulas = [...this.formulas].sort((a,b) => {
            const countA = Object.values(a.elements).reduce((x,y) => x+y, 0);
            const countB = Object.values(b.elements).reduce((x,y) => x+y, 0);
            return countB - countA;
        });

        for (let formula of sortedFormulas) {
            const match = this.checkFormula(grid, rows, cols, formula);
            if (match) return match;
        }

        return null;
    }

    checkFormula(grid, rows, cols, formula) {
        const targetElements = formula.elements;
        const totalTargetBlocks = Object.values(targetElements).reduce((a, b) => a + b, 0);
        // ★最低3ブロック連結が必要★
        // 2ブロック化学式(CO, H₂等)がピース単体で即消えるのを防ぐ
        const minGroupSize = Math.max(totalTargetBlocks, 3);

        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                if (!grid[y][x]) continue;

                // ターゲットに含まれる元素か？
                if (!targetElements[grid[y][x].elem]) continue;

                const group = this.getConnectedGroup(grid, x, y, rows, cols, targetElements);
                
                if (group.length >= minGroupSize) {
                    const matchedSubset = this.findMatchingSubset(group, targetElements, totalTargetBlocks);
                    if (matchedSubset) {
                        return {
                            formula: formula,
                            blocks: matchedSubset
                        };
                    }
                }
            }
        }
        return null; // 見つからなかった
    }

    getConnectedGroup(grid, startX, startY, rows, cols, validElements) {
        if (!grid[startY] || !grid[startY][startX]) return [];
        
        const queue = [{ x: startX, y: startY }];
        const group = [];
        const visited = new Set();
        visited.add(`${startX},${startY}`);

        const dirs = [
            { dx: 0, dy: -1 }, { dx: 0, dy: 1 },
            { dx: -1, dy: 0 }, { dx: 1, dy: 0 }
        ];

        while (queue.length > 0) {
            const { x, y } = queue.shift();
            const cell = grid[y][x];
            if (!cell) continue; // 安全チェック
            group.push({ x, y, block: cell });

            for (let d of dirs) {
                const nx = x + d.dx;
                const ny = y + d.dy;

                if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
                    if (grid[ny][nx] && validElements[grid[ny][nx].elem]) {
                        const key = `${nx},${ny}`;
                        if (!visited.has(key)) {
                            visited.add(key);
                            queue.push({ x: nx, y: ny });
                        }
                    }
                }
            }
        }
        return group;
    }

    findMatchingSubset(group, targetElements, targetSize) {
        const groupMap = new Map();
        group.forEach(g => {
            groupMap.set(`${g.x},${g.y}`, g);
        });

        let foundSubset = null;

        const dfs = (currentPath, currentCounts) => {
            if (foundSubset) return;

            if (currentPath.length === targetSize) {
                let match = true;
                for (let elem in targetElements) {
                    if ((currentCounts[elem] || 0) !== targetElements[elem]) {
                        match = false;
                        break;
                    }
                }
                if (match) {
                    foundSubset = [...currentPath];
                }
                return;
            }

            const nextCandidates = new Map();
            currentPath.forEach(node => {
                const dirs = [
                    { dx: 0, dy: -1 }, { dx: 0, dy: 1 },
                    { dx: -1, dy: 0 }, { dx: 1, dy: 0 }
                ];
                for (let d of dirs) {
                    const nx = node.x + d.dx;
                    const ny = node.y + d.dy;
                    const key = `${nx},${ny}`;
                    if (groupMap.has(key) && !currentPath.find(p => p.x === nx && p.y === ny)) {
                        nextCandidates.set(key, groupMap.get(key));
                    }
                }
            });

            nextCandidates.forEach(cand => {
                if (foundSubset) return;
                const elem = cand.block.elem;
                currentCounts[elem] = (currentCounts[elem] || 0) + 1;
                
                if (currentCounts[elem] <= targetElements[elem]) {
                    currentPath.push(cand);
                    dfs(currentPath, currentCounts);
                    currentPath.pop();
                }
                
                currentCounts[elem] -= 1;
            });
        };

        for (let i = 0; i < group.length; i++) {
            if (foundSubset) break;
            const startNode = group[i];
            const elem = startNode.block.elem;
            
            if (targetElements[elem] > 0) {
                let initCounts = {};
                initCounts[elem] = 1;
                dfs([startNode], initCounts);
            }
        }

        return foundSubset;
    }
}
