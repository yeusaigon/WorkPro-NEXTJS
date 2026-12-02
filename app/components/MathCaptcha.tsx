'use client';

import React, { forwardRef, useEffect, useImperativeHandle, useState } from 'react';

export interface MathCaptchaRef {
  validate: () => boolean;
  refresh: () => void;
}

interface MathCaptchaProps {
  onValidChange?: (valid: boolean) => void;
}

const MathCaptcha = forwardRef<MathCaptchaRef, MathCaptchaProps>(({ onValidChange }, ref) => {
  const [num1, setNum1] = useState(3);
  const [num2, setNum2] = useState(5);
  const [answer, setAnswer] = useState('');
  const [tried, setTried] = useState(false);

  const regenerate = () => {
    const a = Math.floor(Math.random() * 9) + 2;
    const b = Math.floor(Math.random() * 9) + 1;
    setNum1(a);
    setNum2(b);
    setAnswer('');
    setTried(false);
    onValidChange?.(false);
  };

  useEffect(() => {
    regenerate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const expected = num1 + num2;
  const isCorrect = parseInt(answer.trim(), 10) === expected;

  useImperativeHandle(ref, () => ({
    validate: () => {
      setTried(true);
      return isCorrect;
    },
    refresh: () => {
      regenerate();
    },
  }));

  return (
    <div className="ev-captcha-box">
      <div className="ev-captcha-head">
        <label className="ev-label" htmlFor="ev-captcha-input">
          Xác nhận phép tính chống gửi tự động <span className="ev-req">*</span>
        </label>
        <button type="button" onClick={regenerate} className="ev-link-btn">
          Đổi phép tính
        </button>
      </div>
      <div className="ev-captcha-row">
        <div className="ev-captcha-prompt" aria-label="Phép tính xác nhận">
          {num1} + {num2} = ?
        </div>
        <input
          id="ev-captcha-input"
          type="number"
          inputMode="numeric"
          autoComplete="off"
          required
          value={answer}
          onChange={(e) => {
            const v = e.target.value;
            setAnswer(v);
            onValidChange?.(parseInt(v.trim(), 10) === expected);
          }}
          placeholder="Nhập kết quả..."
          className={`ev-input ${tried && !isCorrect ? 'ev-input-error' : ''}`}
        />
      </div>
      {tried && !isCorrect && (
        <p className="ev-field-error">Kết quả phép tính chưa chính xác. Vui lòng kiểm tra lại.</p>
      )}
    </div>
  );
});

MathCaptcha.displayName = 'MathCaptcha';

export default MathCaptcha;
