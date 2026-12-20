import React from 'react';

interface Props {
  onStart: () => void;
}

export const IntroScreen: React.FC<Props> = ({ onStart }) => {
  return (
    <div className="intro-screen">
      <div className="flame-wrap stoked" style={{ marginBottom: 14 }}>
        <div className="flame-core" />
      </div>
      <h1 className="intro-title">CINDERWELL</h1>
      <div className="intro-sub">把最后一簇火留在人间，然后向黑暗借一条路</div>

      <div className="intro-prose">
        <p>夜历七十二年，栖火城只剩最后一炉官方火种。</p>
        <p>
          城务官把一枚滚烫的铁钥匙放在你掌心。钥匙上还沾着炉灰，烫得人想立刻松手。
        </p>
        <p>“从今天起，井下归你。”</p>
        <p>他停了停，又把一张欠条压到钥匙下面。</p>
        <p>“城里的粮食、铁钉和人命，也归你了。”</p>
        <p>
          半个时辰后，盾手阿砾、弩手苇弦，还有提着旧灯的少年小满，站在了你的门外。他们没有问报酬，只问了同一个问题：
        </p>
        <p style={{ color: 'var(--ember-bright)', fontWeight: 600 }}>“炉子还能烧多久？”</p>
      </div>

      <button className="btn btn-primary btn-block" onClick={onStart}>
        接过铁钥匙 · 掌管栖火城
      </button>
    </div>
  );
};
