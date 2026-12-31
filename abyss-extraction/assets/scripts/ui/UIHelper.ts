import { Color, Graphics, Label, Node, UITransform, Layers, view } from 'cc';

export function hexColor(hex: string, alpha = 255): Color {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.substring(0, 2), 16) || 0;
    const g = parseInt(clean.substring(2, 4), 16) || 0;
    const b = parseInt(clean.substring(4, 6), 16) || 0;
    return new Color(r, g, b, alpha);
}

export function createUINode(name: string, parent: Node | null, w = 100, h = 100, x = 0, y = 0): Node {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    const ut = node.addComponent(UITransform);
    ut.setContentSize(w, h);
    node.setPosition(x, y, 0);
    if (parent) parent.addChild(node);
    return node;
}

export function drawBox(
    node: Node,
    fillHex: string,
    fillAlpha = 230,
    strokeHex?: string,
    strokeWidth = 2,
    radius = 12,
): Graphics {
    let g = node.getComponent(Graphics);
    if (!g) g = node.addComponent(Graphics);
    g.clear();
    const ut = node.getComponent(UITransform)!;
    const w = ut.width;
    const h = ut.height;
    g.fillColor = hexColor(fillHex, fillAlpha);
    g.roundRect(-w / 2, -h / 2, w, h, radius);
    g.fill();
    if (strokeHex && strokeWidth > 0) {
        g.strokeColor = hexColor(strokeHex, 255);
        g.lineWidth = strokeWidth;
        g.roundRect(-w / 2, -h / 2, w, h, radius);
        g.stroke();
    }
    return g;
}

export function createLabel(
    text: string,
    parent: Node,
    fontSize = 24,
    colorHex = '#f4f4f5',
    w = 300,
    h = 40,
    x = 0,
    y = 0,
    align: 'left' | 'center' | 'right' = 'center',
    bold = false,
): Label {
    const node = createUINode('Label', parent, w, h, x, y);
    const lb = node.addComponent(Label);
    lb.string = text;
    lb.fontSize = fontSize;
    lb.lineHeight = Math.round(fontSize * 1.35);
    lb.color = hexColor(colorHex);
    lb.isBold = bold;
    lb.overflow = Label.Overflow.SHRINK;
    if (align === 'left') lb.horizontalAlign = Label.HorizontalAlign.LEFT;
    else if (align === 'right') lb.horizontalAlign = Label.HorizontalAlign.RIGHT;
    else lb.horizontalAlign = Label.HorizontalAlign.CENTER;
    lb.verticalAlign = Label.VerticalAlign.CENTER;
    return lb;
}

export function createButton(
    text: string,
    parent: Node,
    w: number,
    h: number,
    x: number,
    y: number,
    onClick: () => void,
    fillHex = '#2a1b3d',
    strokeHex = '#d4af37',
    textHex = '#fef08a',
    fontSize = 24,
): Node {
    const btn = createUINode('Btn_' + text, parent, w, h, x, y);
    drawBox(btn, fillHex, 245, strokeHex, 2.5, 12);
    createLabel(text, btn, fontSize, textHex, w - 16, h - 8, 0, 0, 'center', true);

    btn.on(Node.EventType.TOUCH_START, () => {
        btn.setScale(0.95, 0.95, 1);
    });
    btn.on(Node.EventType.TOUCH_CANCEL, () => {
        btn.setScale(1, 1, 1);
    });
    btn.on(Node.EventType.TOUCH_END, (ev: any) => {
        btn.setScale(1, 1, 1);
        if (ev && ev.propagationStopped !== undefined) ev.propagationStopped = true;
        onClick();
    });
    return btn;
}

/** 全屏遮罩随浏览器可见区域变化，内部面板仍使用原来的设计坐标。 */
export function createViewportNode(name: string, parent: Node): Node {
    const { width, height } = view.getVisibleSize();
    const node = createUINode(name, parent, width, height);
    const transform = node.getComponent(UITransform)!;
    const resize = () => transform.setContentSize(view.getVisibleSize());
    view.on('design-resolution-changed', resize);
    node.once(Node.EventType.NODE_DESTROYED, () => view.off('design-resolution-changed', resize));
    return node;
}

export function createModalBackdrop(parent: Node, name = 'Modal'): Node {
    const bg = createViewportNode(name, parent);
    const paint = () => drawBox(bg, '#05040a', 210, undefined, 0, 0);
    paint();
    bg.on(Node.EventType.SIZE_CHANGED, paint);
    // 吞噬底层触摸事件
    bg.on(Node.EventType.TOUCH_START, (ev: any) => {
        if (ev) ev.propagationStopped = true;
    });
    bg.on(Node.EventType.TOUCH_END, (ev: any) => {
        if (ev) ev.propagationStopped = true;
    });
    return bg;
}

export function formatGold(val: number): string {
    if (val >= 10000) {
        return (val / 10000).toFixed(1) + '万';
    }
    return val.toLocaleString();
}
