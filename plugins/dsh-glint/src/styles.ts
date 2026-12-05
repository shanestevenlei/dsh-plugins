export const styles = String.raw`
.glint-host { position:absolute; inset:0; pointer-events:none !important }
:is([data-dsh-glint],[data-glint-preferences]) {
  --glint-ink:var(--dsw-alias-label-primary, CanvasText);
  --glint-muted:var(--dsw-alias-label-secondary, GrayText);
  --glint-surface:var(--dsw-alias-bg-layer-1, Canvas);
  --glint-line:var(--dsw-alias-border-l3, color-mix(in srgb, CanvasText 12%, transparent));
  --glint-soft:var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, CanvasText 8%, transparent));
  --glint-accent:var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, Highlight));
  --glint-fill:var(--dsw-alias-button-elevated-fill, var(--glint-surface));
  --glint-shadow:var(--dsw-shadow-lv3, 0 4px 20px #0002);
  --glint-enter:260ms;
  --glint-exit:190ms;
  --glint-ease:cubic-bezier(.18,.76,.25,1);
  --glint-spring:cubic-bezier(.16,1.02,.3,1);

  color:var(--glint-ink); font-size:14px; line-height:1.45;
}
[data-dsh-glint] { position:absolute; inset:0; overflow:clip; isolation:isolate; pointer-events:none }
[data-dsh-glint] *, [data-dsh-glint] *::before { box-sizing:border-box }
[data-dsh-glint] :is(button,input) { font:inherit; color:inherit }
[data-dsh-glint] button { cursor:pointer; -webkit-app-region:no-drag }
[data-dsh-glint] button:disabled { cursor:default; opacity:.55 }
[data-dsh-glint] :focus-visible { outline:2px solid var(--glint-accent); outline-offset:2px }
[data-dsh-glint] svg { display:block; width:18px; height:18px; flex:none }
[data-glint-launcher] {
  position:absolute; width:48px; height:48px;
  transition:left var(--glint-enter) var(--glint-ease), top var(--glint-enter) var(--glint-ease);
}
[data-glint-launcher][data-dragging=true] { transition:none }
[data-glint-launcher][data-idle=true] { visibility:hidden }
[data-dsh-glint] :is(.glint-trigger,.glint-wake) {
  position:relative; z-index:3; pointer-events:auto; width:48px; height:48px;
  display:grid; place-items:center; padding:0; border-radius:50%; corner-shape:round;
  border:1px solid var(--glint-line); background:var(--glint-fill); color:var(--glint-ink); box-shadow:var(--glint-shadow);
  touch-action:none; transition:background .16s,scale .16s;
}
[data-dsh-glint] [inert] :is(.glint-trigger,.glint-grip,.glint-entry), [data-dsh-glint] [inert].glint-quick { pointer-events:none }
[data-dsh-glint] .glint-trigger { cursor:grab }
[data-dsh-glint] [data-dragging=true] :is(.glint-trigger,.glint-grip) { cursor:grabbing }
[data-dsh-glint] .glint-trigger:hover { background:var(--dsw-alias-button-floating-hover, var(--glint-soft)) }
[data-dsh-glint] .glint-trigger:active { scale:.96 }
[data-dsh-glint] .glint-trigger svg { width:23px; height:23px; transition:rotate var(--glint-enter) var(--glint-ease) }
[data-dsh-glint][data-mode=fan] [data-open=true] .glint-trigger svg { rotate:45deg }
[data-dsh-glint] .glint-wake { position:absolute; z-index:2; animation:glint-wake var(--glint-enter) var(--glint-ease) both }
[data-dsh-glint] .glint-wake:focus-visible { outline-offset:-4px }
[data-dsh-glint] .glint-wake[data-edge=left] { --wake-x:-10px }
[data-dsh-glint] .glint-wake[data-edge=right] { --wake-x:10px }
[data-dsh-glint] .glint-wake[data-edge=bottom] { --wake-y:10px }
[data-dsh-glint] .glint-wake[data-edge=left] svg { translate:13px 0 }
[data-dsh-glint] .glint-wake[data-edge=right] svg { translate:-13px 0 }
[data-dsh-glint] .glint-wake[data-edge=bottom] svg { translate:0 -13px }
@keyframes glint-wake { from { opacity:0; translate:var(--wake-x,0) var(--wake-y,0) } }
[data-dsh-glint] .glint-quick { position:absolute; z-index:2; pointer-events:auto }
[data-dsh-glint] .glint-entry {
  position:relative; flex:none; display:flex; align-items:center; gap:10px; min-width:0; height:42px;
  border:0; border-radius:9px; padding:0 8px; background:transparent; text-align:left; font-weight:550; white-space:nowrap;
}
[data-dsh-glint] .glint-entry svg, [data-dsh-glint] .glint-row svg { color:currentColor }
[data-dsh-glint] :is(.glint-entry,.glint-row,.glint-grip,.glint-reset,.glint-dismiss):is(:hover,[aria-expanded=true],[aria-current=true]) { background:var(--glint-soft) }
[data-dsh-glint] .glint-arrow { margin-left:auto }
[data-dsh-glint] .glint-arrow svg { color:var(--glint-muted); width:14px; height:14px }
[data-dsh-glint][data-mode=dock] .glint-quick {
  display:flex; flex-direction:column; align-items:center; gap:4px; padding:6px;
  border:1px solid var(--glint-line); border-radius:19px; background:color-mix(in srgb,var(--glint-surface) 84%,transparent);
  backdrop-filter:blur(16px) saturate(1.25); box-shadow:var(--glint-shadow);
}
[data-dsh-glint][data-mode=dock]:not([data-edge=bottom]) .glint-quick {
  max-height:calc(100% - var(--glint-top) - 24px);
  max-height:calc(100dvh - var(--glint-top) - 24px);
}
[data-dsh-glint][data-mode=dock][data-edge=bottom] .glint-quick {
  flex-direction:row; max-width:calc(100vw - 24px);
}
[data-dsh-glint] .glint-grip {
  flex:none; display:grid; place-items:center; width:40px; height:24px; padding:0; border:0; border-radius:8px;
  background:transparent; color:var(--glint-muted); cursor:grab; touch-action:none;
}
[data-dsh-glint] .glint-grip::before { content:""; width:16px; height:4px; border-radius:4px; background:currentColor }
[data-dsh-glint][data-edge=bottom] .glint-grip { width:24px; height:40px }
[data-dsh-glint][data-edge=bottom] .glint-grip::before { width:4px; height:16px }
[data-dsh-glint]:is([data-mode=dock],[data-mode=fan]) .glint-entry { width:40px; height:40px; padding:0; justify-content:center }
[data-dsh-glint][data-mode=dock] .glint-entry { border-radius:12px; transition:scale .18s,background .18s }
[data-dsh-glint][data-mode=dock] .glint-entry:hover { scale:1.14; z-index:1 }
[data-dsh-glint][data-mode=dock] .glint-entry[aria-expanded=true]::after {
  content:""; position:absolute; bottom:3px; left:19px; width:3px; height:3px; border-radius:50%; corner-shape:round; background:currentColor;
}
[data-dsh-glint][data-mode=menu] .glint-quick {
  width:174px; max-width:calc(100vw - 24px); display:grid; padding:6px; border:1px solid var(--glint-line);
  border-radius:14px; background:var(--glint-surface); box-shadow:var(--glint-shadow);
}
[data-dsh-glint] .glint-fan-track { position:absolute; inset:0; width:100%; height:100%; pointer-events:none }
[data-dsh-glint] .glint-rim { fill:none; stroke:var(--glint-line); stroke-width:1 }
[data-dsh-glint] .glint-guide { fill:none; stroke:var(--glint-accent); stroke-width:1.5; stroke-dasharray:2 6; stroke-opacity:.3; stroke-linecap:round }
[data-dsh-glint][data-mode=fan] .glint-entry {
  position:absolute; border-radius:50%; corner-shape:round; border:1px solid var(--glint-line); background:var(--glint-surface);
  box-shadow:var(--dsw-shadow-lv1, 0 2px 4px #0001); opacity:0; transform:translate(var(--from-x),var(--from-y)) scale(.82);
  transition:transform var(--glint-exit) var(--glint-ease),opacity var(--glint-exit),background .16s,scale .18s;
}
[data-dsh-glint][data-mode=fan] [data-open=true] .glint-entry {
  opacity:1; transform:none; transition-duration:var(--glint-enter),var(--glint-enter),.16s,.18s;
  transition-delay:var(--glint-delay),var(--glint-delay),0s,0s;
}
[data-dsh-glint][data-mode=fan] .glint-entry:is(:hover,[aria-expanded=true]) { border-color:var(--glint-accent); scale:1.08; z-index:1 }
[data-dsh-glint][data-mode=fan] .glint-quick, [data-dsh-glint][data-mode=menu] .glint-quick, [data-dsh-glint] .glint-detail {
  visibility:hidden; pointer-events:none; opacity:0;
  transition:opacity var(--glint-exit) var(--glint-spring), visibility 0s linear var(--glint-exit), transform var(--glint-exit) var(--glint-spring);
}
[data-dsh-glint][data-mode=menu] .glint-quick, [data-dsh-glint] .glint-detail {
  transform:translate(var(--slide-x,-10px),var(--slide-y,0)) scale(.96); transform-origin:left 30%;
}
[data-dsh-glint] :is(.glint-quick,.glint-detail)[data-side=left] { --slide-x:8px; transform-origin:right 30% }
[data-dsh-glint] :is(.glint-quick,.glint-detail)[data-side=top] { --slide-x:0px; --slide-y:8px; transform-origin:50% bottom }
[data-dsh-glint] .glint-detail[data-side=below] { --slide-x:0px; --slide-y:-8px; transform-origin:50% top }
[data-dsh-glint][data-mode=menu] [data-open=true] .glint-quick,
[data-dsh-glint][data-mode=fan] [data-open=true] .glint-quick, [data-dsh-glint] .glint-detail[data-visible=true] {
  visibility:visible; pointer-events:auto; opacity:1; transform:none; transition-delay:0s; transition-duration:var(--glint-enter);
}
[data-dsh-glint] .glint-detail {
  position:absolute; z-index:4; width:min(270px,calc(100vw - 24px)); padding:8px;
  border:1px solid var(--glint-line); border-radius:14px; background:var(--glint-surface); box-shadow:var(--glint-shadow);
}
[data-dsh-glint] :is(.glint-detail,.glint-quick)[data-side]::before { content:""; position:absolute }
[data-dsh-glint] :is(.glint-detail,.glint-quick)[data-side=right]::before { inset:0 100% 0 auto; width:10px }
[data-dsh-glint] :is(.glint-detail,.glint-quick)[data-side=left]::before { inset:0 auto 0 100%; width:10px }
[data-dsh-glint] :is(.glint-detail,.glint-quick)[data-side=top]::before { inset:100% 0 auto; height:10px }
[data-dsh-glint] .glint-detail[data-side=below]::before { inset:auto 0 100%; height:10px }
[data-dsh-glint] .glint-content, [data-dsh-glint] .glint-preferences {
  max-height:min(420px,calc(100dvh - var(--glint-top) - 42px)); overflow:auto; overscroll-behavior:contain;
  animation:glint-content-in 240ms var(--glint-spring) both;
}
@keyframes glint-content-in { from { opacity:0; translate:0 7px; scale:.985 } }
[data-dsh-glint] :is(.glint-row,.glint-item) { animation:glint-row-in 260ms var(--glint-spring) both }
[data-dsh-glint] :is(.glint-row,.glint-item):nth-child(n+2) { animation-delay:18ms }
[data-dsh-glint] :is(.glint-row,.glint-item):nth-child(n+4) { animation-delay:32ms }
[data-dsh-glint] :is(.glint-row,.glint-item):nth-child(n+7) { animation-delay:46ms }
@keyframes glint-row-in { from { opacity:0; translate:-4px 0 } }
[data-dsh-glint] .glint-head { display:flex; align-items:center; gap:2px; min-height:30px; margin:0 4px 4px }
[data-dsh-glint] .glint-head h3 { flex:1; min-width:0; margin:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
[data-dsh-glint] .glint-icon-button {
  display:grid; place-items:center; width:28px; height:28px; flex:none; padding:0;
  border:0; border-radius:7px; background:transparent; color:var(--glint-muted);
  transition:background .16s var(--glint-ease), color .16s var(--glint-ease), scale .16s var(--glint-ease);
}
[data-dsh-glint] .glint-icon-button:is(:hover,[aria-expanded=true]) { background:var(--glint-soft); color:var(--glint-ink) }
[data-dsh-glint] .glint-icon-button:active { scale:.94 }
[data-dsh-glint] .glint-field { display:grid; grid-template-rows:0fr; opacity:0; transition:grid-template-rows 240ms var(--glint-spring), opacity 160ms var(--glint-ease), margin-bottom 240ms var(--glint-spring) }
[data-dsh-glint] .glint-field[data-open=true] { grid-template-rows:1fr; opacity:1; margin-bottom:6px }
[data-dsh-glint] .glint-field > div { overflow:hidden; min-height:0 }
[data-dsh-glint] .glint-field .glint-search { margin-bottom:0 }
[data-dsh-glint] .glint-hint {
  position:absolute; left:calc(100% + 8px); top:50%; z-index:6; translate:0 -50%;
  padding:4px 8px; border-radius:7px; border:1px solid var(--glint-line); background:var(--glint-surface);
  box-shadow:var(--dsw-shadow-lv2, 0 2px 8px #0002); font-size:12px; white-space:nowrap; pointer-events:none;
  animation:glint-hint-in 160ms var(--glint-spring) both;
}
@keyframes glint-hint-in { from { opacity:0; translate:-4px -50% } }
[data-dsh-glint] .glint-detail, [data-dsh-glint] .glint-quick { will-change:transform,opacity }
[data-dsh-glint] h3 { font-size:14px; font-weight:650; margin:4px 8px 6px }
[data-dsh-glint] .glint-row {
  display:flex; align-items:center; gap:9px; text-align:left; width:100%; min-height:42px; padding:6px 8px;
  border:0; border-radius:8px; background:transparent;
}
[data-dsh-glint] .glint-item { position:relative; display:flex; align-items:center; border-radius:8px }
[data-dsh-glint] .glint-item[data-has-actions] .glint-row { padding-right:58px }
[data-dsh-glint] .glint-row-actions { position:absolute; right:4px; display:flex; gap:2px; opacity:0; transition:opacity .14s var(--glint-ease) }
[data-dsh-glint] .glint-item:is(:hover,:focus-within) .glint-row-actions { opacity:1 }
[data-dsh-glint] .glint-row-action {
  display:grid; place-items:center; width:22px; height:22px; padding:0;
  border:0; border-radius:6px; background:transparent; color:var(--glint-muted);
  transition:background .14s var(--glint-ease), color .14s var(--glint-ease);
}
[data-dsh-glint] .glint-row-action:is(:hover,[aria-pressed=true]) { background:var(--glint-soft); color:var(--glint-ink) }
[data-dsh-glint] .glint-row-action:active { scale:.92 }
[data-dsh-glint] .glint-chip {
  flex:none; height:24px; padding:0 8px; border:1px solid var(--glint-line); border-radius:999px;
  background:transparent; color:var(--glint-muted); font-size:12px; line-height:1;
  transition:background .16s var(--glint-ease), color .16s var(--glint-ease), border-color .16s var(--glint-ease);
}
[data-dsh-glint] .glint-chip:is(:hover,[aria-pressed=true]) { background:var(--glint-soft); color:var(--glint-ink); border-color:transparent }
[data-dsh-glint] .glint-item[data-menu-open] { flex-wrap:wrap }
[data-dsh-glint] .glint-item[data-menu-open] .glint-row-actions { top:10px; opacity:1 }
[data-dsh-glint] .glint-menu {
  flex:0 0 100%; margin:0; padding:3px 0 5px;
  display:flex; flex-direction:column;
  border-top:1px solid var(--glint-line);
  animation:glint-menu-in 140ms var(--glint-spring) both;
}
[data-dsh-glint] .glint-menu-item {
  height:30px; padding:0 10px; text-align:left; border:0; border-radius:6px; background:transparent;
  color:var(--glint-ink); font-size:13px; white-space:nowrap;
}
[data-dsh-glint] .glint-menu-item:is(:hover,:focus-visible) { background:var(--glint-soft) }
[data-dsh-glint] .glint-rename {
  display:flex; align-items:center; gap:6px; padding:4px 6px; border-radius:8px; background:var(--glint-soft);
}
[data-dsh-glint] .glint-rename input {
  flex:1; min-width:0; height:28px; padding:0 8px; border:1px solid var(--glint-line); border-radius:6px;
  background:var(--glint-surface); color:var(--glint-ink); font:inherit; font-size:13px;
}
[data-dsh-glint] .glint-rename input:focus-visible { outline:2px solid var(--glint-accent); outline-offset:1px }
@keyframes glint-menu-in { from { opacity:0; translate:0 -4px; scale:.98 } }
@media (prefers-reduced-motion: reduce) { [data-dsh-glint] .glint-menu { animation:none } }
[data-dsh-glint] .glint-confirm {
  margin-top:6px; padding:8px; display:flex; flex-direction:column; gap:8px;
  border:1px solid var(--glint-line); border-radius:10px; background:var(--glint-soft);
}
[data-dsh-glint] .glint-confirm p { margin:0; font-size:12px; color:var(--glint-muted) }
[data-dsh-glint] .glint-confirm > span { display:flex; gap:6px; justify-content:flex-end }
[data-dsh-glint] .glint-footer { margin-top:4px; padding-top:4px; border-top:1px solid var(--glint-line) }
@media (hover:none) { [data-dsh-glint] .glint-row-actions { opacity:1 } }
[data-dsh-glint] .glint-account-profile {
  display:flex; align-items:center; gap:10px; min-height:52px; padding:4px 8px 8px;
  margin-bottom:4px; border-bottom:1px solid var(--glint-line);
}
[data-dsh-glint] .glint-account-avatar {
  display:grid; place-items:center; width:32px; height:32px; flex:none;
  border-radius:50%; corner-shape:round; overflow:hidden; background:var(--glint-soft);
}
[data-dsh-glint] .glint-account-avatar img { width:100%; height:100%; object-fit:cover }
[data-dsh-glint] .glint-account-identity { min-width:0 }
[data-dsh-glint] .glint-account-identity :is(strong,small) { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
[data-dsh-glint] .glint-account-identity strong { font-size:14px; font-weight:650 }
[data-dsh-glint] .glint-account-identity small { color:var(--glint-muted); font-size:12px }
[data-dsh-glint] .glint-account-glyph { display:grid; place-items:center; width:18px; height:18px; flex:none }
[data-dsh-glint] .glint-account-glyph svg { width:16px; height:16px }
[data-dsh-glint] .glint-account-glyph .glint-inline-glyph { width:14px; height:14px }
[role="menu"][data-menu-material][style*="--glint-account-bridge"] { opacity:0 !important; pointer-events:none !important }
[data-dsh-glint] .glint-row > svg:last-child { margin-inline-start:auto; flex:none }
[data-dsh-glint] .glint-back {
  display:flex; align-items:center; gap:4px; min-height:28px; margin:0 4px; padding:2px 4px;
  border:0; border-radius:6px; background:transparent; color:var(--glint-muted); cursor:pointer;
}
[data-dsh-glint] .glint-back:hover { background:var(--glint-soft) }
[data-dsh-glint] .glint-back svg { rotate:180deg }
[data-dsh-glint] .glint-row span { min-width:0 }
[data-dsh-glint] .glint-row :is(strong,small) { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
[data-dsh-glint] .glint-row strong { font-weight:550 }
[data-dsh-glint] :is(.glint-row small,.glint-note,.glint-note small) { color:var(--glint-muted); font-size:12px }
[data-dsh-glint] .glint-note, [data-dsh-glint] .glint-error { margin:0; padding:8px; overflow-wrap:anywhere }
[data-dsh-glint] .glint-note small { display:block }
[data-dsh-glint] .glint-error { color:var(--dsw-alias-state-error-primary, CanvasText); font-size:12px }
[data-dsh-glint] .glint-error-floating { position:absolute; left:50%; top:calc(100% + 8px); transform:translateX(-50%); width:220px; z-index:3; border:1px solid var(--glint-line); border-radius:10px; background:var(--glint-surface); box-shadow:var(--glint-shadow) }
[data-dsh-glint] .glint-search {
  display:flex; align-items:center; gap:8px; padding:0 8px; margin-bottom:6px; min-height:36px;
  border:1px solid var(--glint-line); border-radius:8px; color:var(--glint-muted);
  transition:border-color .18s var(--glint-ease), color .18s var(--glint-ease);
}
[data-dsh-glint] .glint-search:focus-within { outline:2px solid var(--glint-accent); outline-offset:-1px }
[data-dsh-glint] .glint-search input { min-width:0; width:100%; border:0; background:transparent; outline:none; color:var(--glint-ink) }
[data-glint-preferences].glint-preferences {
  width:min(360px, 100%); padding:4px;
}
[data-glint-preferences] fieldset { border:0; min-width:0; padding:0; margin:0 0 12px }
[data-glint-preferences] legend { font-weight:650; margin-bottom:6px; color:var(--glint-muted); font-size:12px }
[data-glint-preferences] :is(.glint-mode,.glint-option) { display:flex; align-items:center; gap:9px; min-height:38px; cursor:pointer }
[data-glint-preferences] .glint-mode { padding:4px 8px; margin-bottom:4px; border:1px solid var(--glint-line); border-radius:9px }
[data-glint-preferences] .glint-mode:has(:checked) { background:var(--glint-soft); border-color:var(--glint-accent) }
[data-glint-preferences] :is(.glint-mode,.glint-option) input { margin-left:auto; width:16px; height:16px; accent-color:var(--glint-accent) }
[data-glint-preferences] .glint-option-row { display:flex; align-items:center; gap:4px; border-bottom:1px solid var(--glint-line) }
[data-glint-preferences] .glint-option { flex:1; min-width:0; padding:0 7px }
[data-glint-preferences] .glint-option svg { color:var(--glint-accent); flex:none }
[data-glint-preferences] .glint-option input { flex:none }
[data-glint-preferences] .glint-move-entry {
  flex:none; width:28px; height:28px; display:grid; place-items:center; padding:0;
  border:0; border-radius:6px; background:transparent; color:var(--glint-ink); font:inherit; cursor:pointer;
}
[data-glint-preferences] .glint-move-entry:not([aria-disabled=true]):enabled:hover { background:var(--glint-soft) }
[data-glint-preferences] .glint-move-entry:is([aria-disabled=true],:disabled) { color:var(--glint-muted); opacity:.55; cursor:default }
[data-glint-preferences] .glint-move-entry:focus-visible { outline:2px solid var(--glint-accent); outline-offset:1px }
[data-glint-preferences] .glint-reset { min-height:34px; border:1px solid var(--glint-line); border-radius:8px; padding:4px 9px; background:transparent }
[data-glint-preferences] .glint-sample { position:relative; width:42px; height:32px; border-radius:7px; color:var(--glint-accent); background:var(--glint-soft) }
[data-glint-preferences] .glint-sample :is(i,b) { position:absolute; background:currentColor; border-radius:4px }
[data-glint-preferences] .glint-sample i { left:6px; top:12px; width:8px; height:8px }
[data-glint-preferences] .glint-sample b { width:4px; height:4px; left:23px; opacity:.72 }
[data-glint-preferences] .glint-sample b:nth-of-type(1) { top:8px }
[data-glint-preferences] .glint-sample b:nth-of-type(2) { top:14px }
[data-glint-preferences] .glint-sample b:nth-of-type(3) { top:20px }
[data-glint-preferences] .glint-sample-dock i { display:none }
[data-glint-preferences] .glint-sample-dock b { left:19px }
[data-glint-preferences] .glint-sample-fan b:nth-of-type(2) { left:28px }
[data-glint-preferences] .glint-sample-menu b { width:13px; height:3px; left:20px }
@media (prefers-reduced-motion:reduce) {
  [data-dsh-glint] *, [data-dsh-glint] *::before { animation:none !important; transition:none !important }
}
@media (max-height:420px) {
  [data-dsh-glint][data-mode=dock]:not([data-edge=bottom]) .glint-quick { overflow:auto; scrollbar-width:none }
}
`
