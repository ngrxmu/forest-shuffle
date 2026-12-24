/**
 * 《森森不息》8 步交互式新手教学（本地沙盘演练，不影响联机房间）
 */
(function () {
  window.initForestTutorial = function ({ onStartPractice } = {}) {
    const dialog = document.getElementById('guideDialog');
    if (!dialog) return;

    const UI = window.ForestCardUI;
    const AudioFX = window.ForestAudio;
    const Vfx = window.ForestVfx;

    const titleEl = dialog.querySelector('#guideTitle');
    const textEl = dialog.querySelector('#guideText');
    const stageEl = dialog.querySelector('#guideStage');
    const feedbackEl = dialog.querySelector('#guideFeedback');
    const progressEl = dialog.querySelector('#guideProgress');
    const barEl = dialog.querySelector('#guideBar');
    const backBtn = dialog.querySelector('#guideBack');
    const nextBtn = dialog.querySelector('#guideNext');
    const exitBtn = dialog.querySelector('#guideExit');
    const practiceBtn = dialog.querySelector('#guideStartPractice');

    // 教学专用示例牌
    const DEMO_BIRCH = {
      id: 'demo-birch', kind: 'tree', species: 'birch', name: '桦树',
      cost: 0, treeSymbol: 'birch',
      effectText: '效果：从牌库顶抽 1 张牌', bonusText: '',
      scoreText: '固定 1 分'
    };
    const DEMO_OAK = {
      id: 'demo-oak', kind: 'tree', species: 'oak', name: '橡树',
      cost: 2, treeSymbol: 'oak',
      effectText: '', bonusText: '同色支付奖励：额外回合',
      scoreText: '集齐 8 种基础树每棵 10 分'
    };
    const DEMO_SPLIT_TB = {
      id: 'demo-tb', kind: 'split_tb',
      top: {
        species: 'peacock_butterfly', name: '孔雀蛱蝶', cost: 0,
        treeSymbol: 'linden', tags: ['butterfly', 'insect'],
        effectText: '', bonusText: '', scoreText: '蝴蝶套装 0/3/6/12/20 分'
      },
      bottom: {
        species: 'penny_bun', name: '牛肝菌', cost: 2,
        treeSymbol: 'oak', tags: ['mushroom'],
        effectText: '常驻：打树顶抽 1 牌', bonusText: '', scoreText: '0 分'
      }
    };
    const DEMO_PAY_OAK_1 = {
      id: 'demo-pay-1', kind: 'split_lr',
      left: {
        species: 'red_deer', name: '马鹿', cost: 2,
        treeSymbol: 'oak', tags: ['deer', 'cloven'],
        effectText: '', bonusText: '免费打鹿', scoreText: '每树+植 1 分'
      },
      right: {
        species: 'european_hare', name: '欧洲野兔', cost: 0,
        treeSymbol: 'birch', tags: ['pawed'],
        effectText: '无限同槽', bonusText: '', scoreText: '每只得总兔数分'
      }
    };
    const DEMO_PAY_OAK_2 = {
      id: 'demo-pay-2', kind: 'split_tb',
      top: {
        species: 'eurasian_jay', name: '松鸦', cost: 1,
        treeSymbol: 'oak', tags: ['bird'],
        effectText: '额外回合', bonusText: '', scoreText: '3 分'
      },
      bottom: {
        species: 'firefly', name: '萤火虫', cost: 0,
        treeSymbol: 'birch', tags: ['insect'],
        effectText: '', bonusText: '', scoreText: '套装 0/10/15/20 分'
      }
    };
    const DEMO_PAY_WRONG = {
      id: 'demo-pay-3', kind: 'tree', species: 'beech', name: '山毛榉',
      cost: 1, treeSymbol: 'beech',
      effectText: '抽 1 牌', bonusText: '', scoreText: '≥4 棵每棵 5 分'
    };

    let idx = 0;
    let stepState = {};

    const steps = [
      {
        title: '1. 欢迎来到生机森林：每回合二选一',
        text: '你的目标是在寒冬降临前，在自己面前种下树木并栖息动植物，打造总分最高的生态系统。轮到你时只需从两种行动中二选一：',
        render() {
          stageEl.innerHTML = `
            <div class="guide-quiz-opts">
              <div class="rule-section" style="margin:0">
                <h4>🃏 行动 A：抽 2 张牌</h4>
                <p>从牌库顶或公共「林间空地」任选最多 2 张入手牌（手牌上限 10 张；若已有 9 张只能抽 1 张）。</p>
              </div>
              <div class="rule-section" style="margin:0">
                <h4>🌳 行动 B：打出 1 张牌</h4>
                <p>弃掉对应数量的手牌到林间空地作为费用，种下一棵树，或把双面生态牌塞在树的四周！</p>
              </div>
            </div>
          `;
          setFeedback('点击下方「下一步」，亲手种下你的第一棵树！');
          nextBtn.disabled = false;
        }
      },
      {
        title: '2. 亲手种下第一棵树（附带翻牌机制）',
        text: '树木是森林的骨架，能提供上下左右 4 个栖息槽位。下面这张「桦树」费用为 0，且打出后能抽 1 张牌。点击高亮的桦树种下它！',
        render() {
          const planted = Boolean(stepState.planted);
          stageEl.innerHTML = `
            <div class="guide-demo-row">
              ${planted
                ? UI.renderTreeClusterHTML({
                    uid: 'demo-t1', isSapling: false, species: 'birch', name: '桦树', treeSymbol: 'birch',
                    slots: { top: [], bottom: [], left: [], right: [] }
                  })
                : `<div id="demoPlantBtn">${UI.renderCardHTML(DEMO_BIRCH, { extraClass: 'guide-target' })}</div>`
              }
            </div>
            ${planted ? '<p style="text-align:center;font-size:13px;color:#bef264;margin:10px 0 0">🌱 种树同时会自动从牌库顶翻 1 张牌进入「林间空地」！<br/>💡 提示：手里没树时，任意手牌也可 0 费倒扣种成「小树苗」。</p>' : ''}
          `;
          if (!planted) {
            nextBtn.disabled = true;
            setFeedback('👆 点击发光的「桦树」卡牌来种植它', true);
            stageEl.querySelector('#demoPlantBtn').onclick = () => {
              stepState.planted = true;
              AudioFX?.playPlantTree();
              Vfx?.burst(window.innerWidth / 2, window.innerHeight / 2, 'leaf', 22);
              renderStep();
            };
          } else {
            nextBtn.disabled = false;
            setFeedback('✅ 种植成功！桦树已生根发芽，准备迎接第一位林间住客！');
          }
        }
      },
      {
        title: '3. 双面生态牌：二选一塞进树旁槽位',
        text: '生态牌分为「上下双面」和「左右双面」。打出时只能选其中一半，塞到对应方向的空槽位（另一半藏在树后失效）。请把 0 费的「孔雀蛱蝶」塞到桦树的【树顶】槽位！',
        render() {
          const placed = Boolean(stepState.placedButterfly);
          const tree = {
            uid: 'demo-t1', isSapling: false, species: 'birch', name: '桦树', treeSymbol: 'birch',
            slots: {
              top: placed ? [{ species: 'peacock_butterfly', name: '孔雀蛱蝶', treeSymbol: 'linden' }] : [],
              bottom: [], left: [], right: []
            }
          };
          stageEl.innerHTML = `
            <div class="guide-demo-row">
              ${placed ? '' : UI.renderCardHTML(DEMO_SPLIT_TB)}
              ${UI.renderTreeClusterHTML(tree, { targetSlotDir: placed ? null : 'top', selectableTree: !placed })}
            </div>
          `;
          if (!placed) {
            nextBtn.disabled = true;
            setFeedback('👆 点击桦树上方闪烁的「+ 树顶」槽位，让孔雀蛱蝶栖息上去！', true);
            const slotBtn = stageEl.querySelector('[data-slot-dir="top"]');
            if (slotBtn) {
              slotBtn.onclick = () => {
                stepState.placedButterfly = true;
                AudioFX?.playPlayDweller();
                Vfx?.burst(window.innerWidth / 2, window.innerHeight / 2, 'gold', 20);
                renderStep();
              };
            }
          } else {
            nextBtn.disabled = false;
            setFeedback('✅ 太棒了！双面牌的「下半面牛肝菌」会被藏在树后不再起作用。');
          }
        }
      },
      {
        title: '4. 核心策略：同色支付触发「Bonus 奖励」',
        text: '打出费用 ≥1 的牌时，如果你用来支付的所有手牌都带有目标卡的「树叶颜色」（双面牌任一半面符合即可！），就能触发超强同色奖励！试试选 2 张带【橡树棕叶】的手牌来支付「橡树」(费用 2)，触发额外回合！',
        render() {
          const chosen = stepState.chosenPay || [];
          const payCards = [DEMO_PAY_OAK_1, DEMO_PAY_WRONG, DEMO_PAY_OAK_2];
          const done = Boolean(stepState.bonusDone);

          stageEl.innerHTML = `
            <div class="guide-demo-row" style="margin-bottom:10px">
              ${UI.renderCardHTML(DEMO_OAK)}
              <div style="font-size:22px;color:#fde047">← 选 2 张带「橡」叶的牌支付</div>
            </div>
            <div class="guide-demo-row">
              ${payCards.map((c) => {
                const isOak = UI.cardHasTreeSymbol(c, 'oak');
                const isSel = chosen.includes(c.id);
                return `<div class="demo-pay-wrap" data-id="${c.id}">
                  ${UI.renderCardHTML(c, { selected: isSel, matchBonus: isOak })}
                </div>`;
              }).join('')}
            </div>
          `;

          if (done) {
            nextBtn.disabled = false;
            setFeedback('🌟 同色奖励激活成功！两张双面牌各自都有一面带「橡」叶，直接触发橡树的额外回合！');
            return;
          }

          nextBtn.disabled = true;
          setFeedback(`已选 ${chosen.length}/2 张：点选带有「✨ 同色」标记的 2 张双面牌！`, true);

          stageEl.querySelectorAll('.demo-pay-wrap').forEach((el) => {
            el.onclick = () => {
              const id = el.dataset.id;
              if (id === 'demo-pay-3') {
                AudioFX?.playClick();
                setFeedback('❌ 这张是「山毛榉绿叶」，不含橡树棕叶！请选带有「✨ 同色」标签的两张牌。', true);
                return;
              }
              const set = new Set(chosen);
              if (set.has(id)) set.delete(id);
              else set.add(id);
              stepState.chosenPay = [...set];
              AudioFX?.playClick();
              if (stepState.chosenPay.length === 2) {
                stepState.bonusDone = true;
                AudioFX?.playBonus();
                Vfx?.burst(window.innerWidth / 2, window.innerHeight / 2, 'gold', 30);
              }
              renderStep();
            };
          });
        }
      },
      {
        title: '5. 生态连携与爆分流派',
        text: '《森森不息》的魅力在于物种之间的连锁加分！记住几个经典得分组合：',
        render() {
          stageEl.innerHTML = `
            <div class="encyclopedia-grid">
              <div class="ency-card">
                <img src="assets/art/wolf.webp" alt="狼" />
                <div class="ency-info"><strong>🦌 鹿狼流</strong><br/>每只狼按你的鹿类数量 ×5 分！搭配马鹿、西方狍、黇鹿滚雪球。</div>
              </div>
              <div class="ency-card">
                <img src="assets/art/european_hare.webp" alt="野兔" />
                <div class="ency-info"><strong>🐇 野兔赤狐流</strong><br/>无限只野兔可挤在同一个槽位，得分按 n² 飙升，赤狐再每兔抽牌+加分！</div>
              </div>
              <div class="ency-card">
                <img src="assets/art/peacock_butterfly.webp" alt="蝴蝶" />
                <div class="ency-info"><strong>🦋 蝴蝶套装 + 刺猬</strong><br/>5 种不同蝴蝶 0 费白嫖 20 分，树底放刺猬还能再吃蝴蝶倍率！</div>
              </div>
              <div class="ency-card">
                <img src="assets/art/chanterelle.webp" alt="鸡油菌" />
                <div class="ency-info"><strong>🍄 蘑菇过牌引擎</strong><br/>鸡油菌/毒蝇伞/牛肝菌/环柄菇打出后常驻触发抽牌，越打手牌越多！</div>
              </div>
            </div>
          `;
          setFeedback('💡 实战中随时可以点击顶部「📖 图鉴」查看所有 8 种树木和 49 种生物的精确计分！');
          nextBtn.disabled = false;
        }
      },
      {
        title: '6. 林间空地（满 10 清空）与洞穴冬储',
        text: '你支付费用弃掉的牌不会消失，而是落入公共「林间空地」——对手抽牌时可以捡走它们！同时要留意两个重要规则：',
        render() {
          stageEl.innerHTML = `
            <div class="guide-demo-row" style="align-items:stretch">
              <div class="rule-section" style="flex:1;min-width:220px;margin:0">
                <h4>🍂 空地满 10 张落叶清扫</h4>
                <p>每名玩家回合结束时，若林间空地达到 <strong>10 张或以上</strong>，所有空地牌会立刻全部移出游戏！</p>
              </div>
              <div class="rule-section" style="flex:1;min-width:220px;margin:0;display:flex;gap:10px;align-items:center">
                <img src="assets/art/cave.webp" alt="洞穴" style="width:68px;height:68px;border-radius:10px;object-fit:cover" />
                <div>
                  <h4>🕳 洞穴每张稳赚 1 分</h4>
                  <p>棕熊能把整个空地一口扫进洞穴；浣熊能把手牌塞入洞穴并等量换新牌！</p>
                </div>
              </div>
            </div>
          `;
          setFeedback('💡 看到林间空地堆到 7~8 张时，如果手里有「棕熊」，直接一口全吞进洞穴爽赚十几分！');
          nextBtn.disabled = false;
        }
      },
      {
        title: '7. 寒冬降临：第 3 张冬季卡立刻结束！',
        text: '牌库底部三分之一混入了 3 张「冬季卡」。每翻出 1 张冬季卡就会立刻补抽 1 张替代牌——但请判断下面这个关键问题：',
        render() {
          const answered = stepState.winterQuizDone;
          stageEl.innerHTML = `
            <div class="guide-demo-row" style="margin-bottom:10px">
              <img src="assets/art/winter.webp" alt="冬季卡" style="width:110px;height:110px;border-radius:14px;object-fit:cover;border:2px solid #7dd3fc" />
              <div style="max-width:420px;font-size:13.5px;color:#e0f2fe">
                <strong>考考你：</strong>当牌库翻出<strong>第 3 张冬季卡</strong>时，会发生什么？
              </div>
            </div>
            <div class="guide-quiz-opts">
              <button type="button" class="guide-quiz-btn" data-ans="wrong1">A. 大家再把这一轮打完才结束</button>
              <button type="button" class="guide-quiz-btn${answered ? ' correct' : ''}" data-ans="right">B. 游戏立刻终止，马上结算全场森林总分！</button>
              <button type="button" class="guide-quiz-btn" data-ans="wrong2">C. 所有人弃掉一半手牌继续玩</button>
            </div>
          `;
          if (answered) {
            nextBtn.disabled = false;
            setFeedback('✅ 完全正确！所以一旦翻出第 2 张冬季卡，手上的高分大牌就要抓紧打出去啦！');
            return;
          }
          nextBtn.disabled = true;
          setFeedback('👇 请点击你认为正确的选项', true);
          stageEl.querySelectorAll('.guide-quiz-btn').forEach((btn) => {
            btn.onclick = () => {
              if (btn.dataset.ans === 'right') {
                stepState.winterQuizDone = true;
                AudioFX?.playBonus();
                renderStep();
              } else {
                btn.classList.add('wrong');
                AudioFX?.playClick();
                setFeedback('❌ 不对哦！《森森不息》中第 3 张冬季卡一出现就立刻终局，没有最后一轮！', true);
              }
            };
          });
        }
      },
      {
        title: '8. 恭喜毕业！开启你的第一片森林吧 🌲',
        text: '你已经掌握了《森森不息》的全部核心规则！系统会自动帮你计算所有复杂物种连携得分、提示同色奖励与合法槽位。现在就可以一键开启 2 人 AI 实战练手，或邀请好友开黑！',
        render() {
          stageEl.innerHTML = `
            <div class="guide-demo-row">
              <img src="assets/art/oak.webp" style="width:78px;height:78px;border-radius:12px;object-fit:cover" />
              <img src="assets/art/brown_bear.webp" style="width:78px;height:78px;border-radius:12px;object-fit:cover" />
              <img src="assets/art/tawny_owl.webp" style="width:78px;height:78px;border-radius:12px;object-fit:cover" />
              <img src="assets/art/red_deer.webp" style="width:78px;height:78px;border-radius:12px;object-fit:cover" />
            </div>
            <p style="text-align:center;color:#d9f99d;font-size:13.5px;margin:12px 0 0">
              ✅ 提示：开局 6 张牌如果完全没有树木卡，系统会自动弹出一次免费「起手重抽」机会！
            </p>
          `;
          setFeedback('🎉 教程完成！点击右下角按钮立即开启实战，或关闭返回房间。');
          nextBtn.disabled = false;
        }
      }
    ];

    function setFeedback(msg, isWarn = false) {
      feedbackEl.textContent = msg;
      feedbackEl.classList.toggle('warn', Boolean(isWarn));
    }

    function renderStep() {
      const s = steps[idx];
      progressEl.textContent = `${idx + 1} / ${steps.length}`;
      barEl.style.width = `${((idx + 1) / steps.length) * 100}%`;
      titleEl.textContent = s.title;
      textEl.textContent = s.text;
      backBtn.disabled = idx === 0;
      const isLast = idx === steps.length - 1;
      nextBtn.textContent = isLast ? '完成教程' : '下一步 →';
      practiceBtn.classList.toggle('hidden', !isLast || typeof onStartPractice !== 'function');
      s.render();
    }

    function openTutorial() {
      idx = 0;
      stepState = {};
      if (!dialog.open) dialog.showModal();
      renderStep();
      AudioFX?.playClick();
    }

    function closeTutorial() {
      if (dialog.open) dialog.close();
    }

    backBtn.onclick = () => {
      if (idx > 0) {
        idx -= 1;
        AudioFX?.playClick();
        renderStep();
      }
    };

    nextBtn.onclick = () => {
      AudioFX?.playClick();
      if (idx < steps.length - 1) {
        idx += 1;
        renderStep();
      } else {
        closeTutorial();
      }
    };

    exitBtn.onclick = closeTutorial;
    practiceBtn.onclick = () => {
      closeTutorial();
      if (typeof onStartPractice === 'function') onStartPractice();
    };

    document.querySelectorAll('[data-guide]').forEach((btn) => {
      btn.addEventListener('click', openTutorial);
    });

    return { open: openTutorial, close: closeTutorial };
  };
})();
