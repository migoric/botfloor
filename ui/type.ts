/**
 * 字体系统：界面全是系统无衬线，只有「读的东西」用系统衬线（New York + 宋体），
 * 机器的东西（编号、命令行、路径）用系统等宽。
 * 任务标题、结果正文是文档，不是控件——衬线把它们和按钮、标签区分开。
 */
export const SERIF = "ui-serif, 'New York', 'Songti SC', 'STSong', 'Noto Serif CJK SC', serif";
export const MONO = "ui-monospace, 'SF Mono', 'SFMono-Regular', Menlo, Monaco, monospace";

/** 分区小标题：中文不做大字距，只收一点语义重量 */
export const EYEBROW = "text-[11px] font-semibold tracking-[0.05em] text-faint";
