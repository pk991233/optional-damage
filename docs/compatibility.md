# 系統相容性

Optional Damage v1.0.0 的支援範圍為 Foundry VTT 13 與 DND5e 5.0.0～5.3.3。

## v1.0.0　首個正式主版本

v1.0.0 使用 v0.12.0 的模組程式與設定格式。以下為在 Foundry 13.351、DND5e 5.3.3 與 Midi-QOL 13.0.63 的整合測試紀錄。

- 使用二環起始 `3d8`、每升一環增加 `1d8` 的自訂光耀附傷完成一次武器命中。選三環後，聊天卡記錄一筆 `4d8` 光耀共 15 點，另有武器揮砍 3 點。Midi-QOL 共扣目標 18 HP，三環法術位從 3 減至 2。
- 第二次命中後選擇同一附傷，關閉傷害視窗。聊天卡保留攻擊骰，Midi-QOL 回到等待擲傷害，目標 HP 與法術位均維持原值。

## v0.12.0　自訂附傷升環

- 在 Foundry 13.351／DND5e 5.3.3 的原生傷害視窗，以二環 `3d8` 光耀、每環增加 `1d8` 的自訂附傷，依序切換二環、三環、五環契約位，再回二環，預覽依序為 `3d8`、`4d8`、`6d8`、`3d8`。確認五環時實際擲出六顆 d8，只扣一個契約位。取消擲骰會保留環位。
- 在快捷新增中開關「消耗一個法術位」，確認額外欄位會跟著顯示和隱藏。儲存並重載後，分別驗證只增加骰數、只增加公式，以及同時設定骰數和公式的項目。
- 162 項自動化測試全部通過。涵蓋世界與個人設定、舊資料相容、起始環位限制、一般與契約法術位、來回切換環位、重擊與單次扣除。
- 混合公式可同時增加骰數和固定傷害。例如每環增加 `1d4 + 2`，升兩環時會額外擲兩顆 d4 並加入共 4 點。基礎公式裡的加值照原設定計算。

## v0.11.0　閃耀斬與自訂法術位

- 在 Foundry 13.351／DND5e 5.3.3 的原生傷害視窗中，巨劍可選閃耀斬，短弓不會列出。閃耀斬使用二環為 `2d6` 光耀，使用三環為 `3d6` 光耀。
- 實測先選至聖斬再選閃耀斬，也反向切換。兩次都只加入最後勾選的附傷，只消耗最後選定的一個法術位，三環契約位亦可使用。取消傷害擲骰會保留環位。
- 用快捷新增建立兩個自訂項目，其中一個勾選法術位消耗。重新載入後，該項目擲出設定的 `1d4 + 1` 並消耗所選環位。另一個項目及舊格式項目在環位用完時仍可用。
- 156 項自動化測試全部通過，涵蓋徒手與投擲武器判斷、同批擲骰重複評估、原生傷害與額外傷害互斥、共用最後一個環位，以及三語介面。本版新功能的世界實測使用原生 DND5e 5.3.3。

## v0.10.0 翻譯驗證

- 在獨立的 Foundry 13.351／DND5e 5.3.3 世界切換繁中、簡中與英文，透過角色的原生武器傷害視窗勾選獵人印記，確認基礎 1d8 以外只加一次 1d6。三種語言均保留自訂附傷名稱。
- 同時登入簡中 GM 與英文玩家帳號。僅覆蓋簡中標題的翻譯包生效後，GM 看到人工標題與 AI 補譯的選項。玩家看到英文傷害視窗，也能開啟自己的附傷設定。
- 簡中玩家沒有安裝系統傷害類型翻譯時，畫面顯示「力场」。載入含該項翻譯的 DND5e 語言包後，改為顯示該語言包提供的用詞。
- 以 `node --test tests/*.test.mjs` 執行 147 項自動化測試，全部通過。本版世界實測採用原生 DND5e 流程。較早系統版本與 Midi-QOL 的驗證範圍列於下方。

## v0.9.6 驗證

- 涵蓋野蠻攻擊效果的來源、生效狀態、近戰重擊加骰、武器與兼用骰面，以及暴徒刺殺在物品、活動或連結資源上的免費使用。
- DND5e 5.0.0 與 5.3.3 的原生武器傷害配置均驗證了兼用武器、重擊額外骰及其他傷害項目。核心物件使用模擬資料，v0.9.6 仍待實際世界驗證。

## v0.9.5 驗證

- 在 Node.js 24 重跑全部 127 項測試，包括兩種重斬共用最後一個契約位、保留面板的局部重繪、普通與重擊切換、特性來源、自訂別名及舊設定升級。
- DND5e 5.0.0 與 5.3.3 的原生結算程式各驗證 8 種情境，涵蓋視窗起始選擇、最後按鈕以及強力重擊開關。武器與偷襲依系統設定結算，野蠻攻擊只在最後選重擊時加入一顆骰。測試使用模擬的 Foundry 核心物件。
- 使用者在世界測試確認 v0.9.5 的至聖斬與魔能重斬正常。最近由使用者完成整輪世界測試的是 v0.9.3，環境為 Foundry 13.351、DND5e 5.3.3 與 Midi-QOL。

## 先前的相容性核對

v0.9.4 將版本範圍向下擴充至 DND5e 5.0.0。當時核對了 DND5e 5.0.0、5.1.0、5.2.0、5.3.3 的原始碼，將各版本的 `buildEvaluate` 與資源扣除程式接合，檢查預覽、正式擲骰與同批擲骰重複評估。中間各 patch 版尚未逐版進行世界實測。

## 核對的介面

四個版本均保留：
- BasicRoll.buildEvaluate(rolls, config, message) 與 evaluate=false 預覽控制。
- DamageRollConfigurationDialog、config、rebuild() 與 postBuild 傷害設定 hook。
- Item／Activity 的 uses.max、uses.spent。
- Class 的 hd.denomination、hd.max、hd.spent。
- itemUses、activityUses、生命骰消耗對應欄位。

原始碼位置（各連結可切換對應 release 標籤）：
- [BasicRoll](https://github.com/foundryvtt/dnd5e/blob/release-5.0.0/module/dice/basic-roll.mjs)
- [Roll dialog](https://github.com/foundryvtt/dnd5e/blob/release-5.0.0/module/applications/dice/roll-configuration-dialog.mjs)
- [Damage dialog](https://github.com/foundryvtt/dnd5e/blob/release-5.0.0/module/applications/dice/damage-configuration-dialog.mjs)
- [Class](https://github.com/foundryvtt/dnd5e/blob/release-5.0.0/module/data/item/class.mjs)
- [Uses](https://github.com/foundryvtt/dnd5e/blob/release-5.0.0/module/data/shared/uses-field.mjs)
- [Consumption](https://github.com/foundryvtt/dnd5e/blob/release-5.0.0/module/data/activity/fields/consumption-targets-field.mjs)

## 舊版世界實測

使用獨立測試世界，先確認原生傷害視窗，再以與該系統版本相容的 Midi-QOL 測試：
1. 普通附傷與取消視窗。
2. 火／霜巨人次數、至聖斬與魔能重斬法術位。
3. Psionic Energy Die、Focus Point、活殺自在獨立次數。
4. 混合生命骰、最後一次資源、互斥切換。
5. 玩家個人自訂與快捷新增。

本次沒有改寫規則版本，也不會補齊角色卡未匯入的特性。系統版本相容與角色規則採 2014／2024 是不同設定。
