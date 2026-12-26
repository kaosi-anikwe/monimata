// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Vector art for "Your plan is ready" (Figma O17, 74:19496): the hero naira
 * coin, the four small coins around it and the soft glow behind. Converted
 * from Figma's SVG export with every gradient, mask, blur and shadow kept, so
 * they draw as in Figma at any size. Each draws once; the page moves them
 * with view transforms.
 *
 * Shapes are Figma's: edit them in Figma and export again rather than by
 * hand. The one change by hand: the glow takes its colour from the theme.
 */
import Svg, {
  Circle,
  Defs,
  Ellipse,
  FeBlend,
  FeColorMatrix,
  FeFlood,
  FeGaussianBlur,
  FeOffset,
  Filter,
  G,
  LinearGradient,
  Mask,
  Path,
  Stop,
} from "react-native-svg";

import type { VectorSize } from "../stage/vectors";

export function HeroCoin({ width = 223.483, height = 221.854 }: VectorSize) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 223.483 221.854"
      fill="none"
    >
      <G filter="url(#hero_filter0_d_0_65)">
        <Path
          d="M31.9261 84.4088V102.326C31.9261 120.903 40.3352 138.718 55.3035 151.854C70.2718 164.989 90.5731 172.369 111.741 172.369C132.91 172.369 153.211 164.989 168.179 151.854C183.148 138.718 191.557 120.903 191.557 102.326V84.4088H31.9261Z"
          fill="url(#hero_paint0_linear_0_65)"
        />
        <G>
          <Ellipse
            cx="111.741"
            cy="84.4088"
            rx="79.8153"
            ry="70.042"
            fill="url(#hero_paint1_linear_0_65)"
          />
          <Mask id="hero_stroke0_0_65" fill="white">
            <Path d="M191.557 84.4088C191.557 123.092 155.822 154.451 111.741 154.451C67.6607 154.451 31.9262 123.092 31.9262 84.4088C31.9262 45.7256 67.6607 14.3668 111.741 14.3668C155.822 14.3668 191.557 45.7256 191.557 84.4088Z" />
          </Mask>
          <Ellipse
            cx="111.741"
            cy="84.4088"
            rx="79.8153"
            ry="70.042"
            strokeWidth="3.99077"
            stroke="#EEF9E4"
            mask="url(#hero_stroke0_0_65)"
          />
        </G>
        <Ellipse
          cx="111.741"
          cy="84.4087"
          rx="64.6504"
          ry="56.734"
          fill="url(#hero_paint2_linear_0_65)"
        />
        <Mask id="hero_stroke1_0_65" fill="white">
          <Path d="M176.392 84.4087C176.392 115.742 147.447 141.143 111.741 141.143C76.036 141.143 47.091 115.742 47.091 84.4087C47.091 53.0754 76.036 27.6747 111.741 27.6747C147.447 27.6747 176.392 53.0754 176.392 84.4087Z" />
        </Mask>
        <Ellipse
          opacity="0.5"
          cx="111.741"
          cy="84.4087"
          rx="64.6504"
          ry="56.734"
          strokeWidth="5.58707"
          stroke="#2D6A2D"
          mask="url(#hero_stroke1_0_65)"
        />
        <Path
          d="M142.965 80.1873V85.5598H80.5184V80.1873H142.965ZM142.965 91.792V97.1645H80.5184V91.792H142.965ZM138.465 60.094V115.109H125.639L100.691 83.3571H100.262V115.109H85.1406V60.094H98.1503L122.853 91.792H123.374V60.094H138.465Z"
          fill="#EEF9E4"
        />
        <Path
          d="M142.965 76.9947V82.3672H80.5184V76.9947H142.965ZM142.965 88.5994V93.9719H80.5184V88.5994H142.965ZM138.465 56.9014V111.916H125.639L100.691 80.1645H100.263V111.916H85.1407V56.9014H98.1504L122.853 88.5994H123.374V56.9014H138.465Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="hero_filter0_d_0_65"
          x="-1.96946e-07"
          y="1.013e-07"
          width="223.483"
          height="221.854"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <FeOffset dy="17.5594" />
          <FeGaussianBlur stdDeviation="15.9631" />
          <FeColorMatrix
            type="matrix"
            values="0 0 0 0 0.05 0 0 0 0 0.15 0 0 0 0 0.05 0 0 0 0.22 0"
          />
          <FeBlend
            mode="normal"
            in2="BackgroundImageFix"
            result="effect1_dropShadow_0_65"
          />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="effect1_dropShadow_0_65"
            result="shape"
          />
        </Filter>
        <LinearGradient
          id="hero_paint0_linear_0_65"
          x1="31.9261"
          y1="128.389"
          x2="191.557"
          y2="128.389"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="hero_paint1_linear_0_65"
          x1="54.7305"
          y1="34.3788"
          x2="153.943"
          y2="147.435"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
        <LinearGradient
          id="hero_paint2_linear_0_65"
          x1="65.5626"
          y1="43.8844"
          x2="145.925"
          y2="135.46"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#CAE8B4" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function CoinRight({ width = 49.3674, height = 41.1395 }: VectorSize) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 49.3674 41.1395"
      fill="none"
    >
      <G filter="url(#cr_filter0_d_0_59)">
        <Path
          d="M7.05254 14.3401V19.0417C7.05254 22.0033 8.91011 24.8435 12.2166 26.9376C15.5231 29.0317 20.0077 30.2082 24.6837 30.2082C29.3598 30.2082 33.8444 29.0317 37.1509 26.9376C40.4574 24.8435 42.3149 22.0033 42.3149 19.0417V14.3401L7.05254 14.3401Z"
          fill="url(#cr_paint0_linear_0_59)"
        />
        <G>
          <Ellipse
            cx="24.6837"
            cy="14.34"
            rx="17.6312"
            ry="11.1664"
            fill="url(#cr_paint1_linear_0_59)"
          />
          <Mask id="cr_stroke0_0_59" fill="white">
            <Path d="M42.3149 14.34C42.3149 20.5071 34.4211 25.5065 24.6837 25.5065C14.9462 25.5065 7.05248 20.5071 7.05248 14.34C7.05248 8.173 14.9462 3.17362 24.6837 3.17362C34.4211 3.17362 42.3149 8.173 42.3149 14.34Z" />
          </Mask>
          <Ellipse
            cx="24.6837"
            cy="14.34"
            rx="17.6312"
            ry="11.1664"
            strokeWidth="1.17541"
            stroke="#EEF9E4"
            mask="url(#cr_stroke0_0_59)"
          />
        </G>
        <Ellipse
          cx="24.684"
          cy="14.3401"
          rx="14.2813"
          ry="9.04481"
          fill="url(#cr_paint2_linear_0_59)"
        />
        <Mask id="cr_stroke1_0_59" fill="white">
          <Path d="M38.9652 14.3401C38.9652 19.3354 32.5713 23.3849 24.684 23.3849C16.7966 23.3849 10.4027 19.3354 10.4027 14.3401C10.4027 9.34482 16.7966 5.29532 24.684 5.29532C32.5713 5.29532 38.9652 9.34482 38.9652 14.3401Z" />
        </Mask>
        <Ellipse
          opacity="0.5"
          cx="24.684"
          cy="14.3401"
          rx="14.2813"
          ry="9.04481"
          strokeWidth="1.23418"
          stroke="#2D6A2D"
          mask="url(#cr_stroke1_0_59)"
        />
        <Path
          d="M31.5808 13.158V14.0146H17.7864V13.158H31.5808ZM31.5808 15.0081V15.8646H17.7864V15.0081H31.5808ZM30.5868 9.95468V18.7254H27.7536L22.2426 13.6634H22.1479V18.7254H18.8075V9.95468H21.6813L27.1382 15.0081H27.2532V9.95468H30.5868Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="cr_filter0_d_0_59"
          x="0"
          y="0"
          width="49.3674"
          height="41.1395"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <FeOffset dy="3.87886" />
          <FeGaussianBlur stdDeviation="3.52624" />
          <FeColorMatrix
            type="matrix"
            values="0 0 0 0 0.05 0 0 0 0 0.15 0 0 0 0 0.05 0 0 0 0.22 0"
          />
          <FeBlend
            mode="normal"
            in2="BackgroundImageFix"
            result="effect1_dropShadow_0_59"
          />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="effect1_dropShadow_0_59"
            result="shape"
          />
        </Filter>
        <LinearGradient
          id="cr_paint0_linear_0_59"
          x1="7.05254"
          y1="22.2741"
          x2="42.3149"
          y2="22.2741"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="cr_paint1_linear_0_59"
          x1="12.09"
          y1="6.36403"
          x2="26.5113"
          y2="29.1346"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
        <LinearGradient
          id="cr_paint2_linear_0_59"
          x1="14.483"
          y1="7.87955"
          x2="26.1643"
          y2="26.3237"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#CAE8B4" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function CoinLeft({ width = 71.5307, height = 56.6285 }: VectorSize) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 71.5307 56.6285"
      fill="none"
    >
      <G filter="url(#cl_filter0_d_0_86)">
        <Path
          d="M10.2187 19.5006V25.8873C10.2187 29.8396 12.9102 33.6301 17.7011 36.4248C22.492 39.2195 28.9899 40.7895 35.7653 40.7895C42.5407 40.7895 49.0386 39.2195 53.8295 36.4248C58.6205 33.6301 61.312 29.8396 61.312 25.8873V19.5006L10.2187 19.5006Z"
          fill="url(#cl_paint0_linear_0_86)"
        />
        <G>
          <Ellipse
            cx="35.7654"
            cy="19.5006"
            rx="25.5467"
            ry="14.9022"
            fill="url(#cl_paint1_linear_0_86)"
          />
          <Mask id="cl_stroke0_0_86" fill="white">
            <Path d="M61.312 19.5006C61.312 27.7309 49.8744 34.4028 35.7654 34.4028C21.6563 34.4028 10.2187 27.7309 10.2187 19.5006C10.2187 11.2704 21.6563 4.5984 35.7654 4.5984C49.8744 4.5984 61.312 11.2704 61.312 19.5006Z" />
          </Mask>
          <Ellipse
            cx="35.7654"
            cy="19.5006"
            rx="25.5467"
            ry="14.9022"
            strokeWidth="1.41926"
            stroke="#EEF9E4"
            mask="url(#cl_stroke0_0_86)"
          />
        </G>
        <Ellipse
          cx="35.7651"
          cy="19.5007"
          rx="20.6928"
          ry="12.0708"
          fill="url(#cl_paint2_linear_0_86)"
        />
        <Mask id="cl_stroke1_0_86" fill="white">
          <Path d="M56.4579 19.5007C56.4579 26.1672 47.1934 31.5715 35.7651 31.5715C24.3367 31.5715 15.0723 26.1672 15.0723 19.5007C15.0723 12.8341 24.3367 7.42987 35.7651 7.42987C47.1934 7.42987 56.4579 12.8341 56.4579 19.5007Z" />
        </Mask>
        <Ellipse
          opacity="0.5"
          cx="35.7651"
          cy="19.5007"
          rx="20.6928"
          ry="12.0708"
          strokeWidth="1.78827"
          stroke="#2D6A2D"
          mask="url(#cl_stroke1_0_86)"
        />
        <Path
          d="M45.7588 17.9232V19.0663H25.7714V17.9232H45.7588ZM45.7588 20.3923V21.5353H25.7714V20.3923H45.7588ZM44.3185 13.6482V25.3532H40.2133L32.2281 18.5977H32.091V25.3532H27.2509V13.6482H31.4149L39.3217 20.3923H39.4882V13.6482H44.3185Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="cl_filter0_d_0_86"
          x="-9.39181e-08"
          y="-1.45132e-07"
          width="71.5307"
          height="56.6285"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <FeOffset dy="5.62027" />
          <FeGaussianBlur stdDeviation="5.10933" />
          <FeColorMatrix
            type="matrix"
            values="0 0 0 0 0.05 0 0 0 0 0.15 0 0 0 0 0.05 0 0 0 0.22 0"
          />
          <FeBlend
            mode="normal"
            in2="BackgroundImageFix"
            result="effect1_dropShadow_0_86"
          />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="effect1_dropShadow_0_86"
            result="shape"
          />
        </Filter>
        <LinearGradient
          id="cl_paint0_linear_0_86"
          x1="10.2187"
          y1="30.1451"
          x2="61.312"
          y2="30.1451"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="cl_paint1_linear_0_86"
          x1="17.5177"
          y1="8.85618"
          x2="36.049"
          y2="40.6241"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
        <LinearGradient
          id="cl_paint2_linear_0_86"
          x1="20.9845"
          y1="10.8787"
          x2="35.9948"
          y2="36.6106"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#CAE8B4" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function CoinFarLeft({ width = 31.316, height = 26.3053 }: VectorSize) {
  return (
    <Svg width={width} height={height} viewBox="0 0 31.316 26.3053" fill="none">
      <G filter="url(#cfl_filter0_f_0_80)">
        <Path
          d="M1.87898 11.2737L1.87898 15.0316C1.87898 17.5232 3.3307 19.9128 5.91477 21.6747C8.49884 23.4366 12.0036 24.4264 15.658 24.4264C19.3124 24.4264 22.8172 23.4366 25.4013 21.6747C27.9853 19.9128 29.4371 17.5232 29.4371 15.0316V11.2737L1.87898 11.2737Z"
          fill="url(#cfl_paint0_linear_0_80)"
        />
        <G>
          <Ellipse
            cx="15.658"
            cy="11.2738"
            rx="13.779"
            ry="9.3948"
            fill="url(#cfl_paint1_linear_0_80)"
          />
          <Mask id="cfl_stroke0_0_80" fill="white">
            <Path d="M29.437 11.2738C29.437 16.4624 23.268 20.6686 15.658 20.6686C8.04805 20.6686 1.87896 16.4624 1.87896 11.2738C1.87896 6.08515 8.04805 1.87896 15.658 1.87896C23.268 1.87896 29.437 6.08515 29.437 11.2738Z" />
          </Mask>
          <Ellipse
            cx="15.658"
            cy="11.2738"
            rx="13.779"
            ry="9.3948"
            strokeWidth="1.25264"
            stroke="#EEF9E4"
            mask="url(#cfl_stroke0_0_80)"
          />
        </G>
        <Ellipse
          cx="15.6582"
          cy="11.2736"
          rx="11.161"
          ry="7.60979"
          fill="url(#cfl_paint2_linear_0_80)"
        />
        <Mask id="cfl_stroke1_0_80" fill="white">
          <Path d="M26.8192 11.2736C26.8192 15.4764 21.8223 18.8834 15.6582 18.8834C9.49413 18.8834 4.49717 15.4764 4.49717 11.2736C4.49717 7.07087 9.49413 3.66386 15.6582 3.66386C21.8223 3.66386 26.8192 7.07087 26.8192 11.2736Z" />
        </Mask>
        <Ellipse
          opacity="0.5"
          cx="15.6582"
          cy="11.2736"
          rx="11.161"
          ry="7.60979"
          strokeWidth="1.25264"
          stroke="#2D6A2D"
          mask="url(#cfl_stroke1_0_80)"
        />
        <Path
          d="M21.0483 10.2792V10.9998H10.2677V10.2792H21.0483ZM21.0483 11.8357V12.5563H10.2677V11.8357H21.0483ZM20.2714 7.58402V14.9632H18.0572L13.7503 10.7043H13.6763L13.6763 14.9632H11.0657L11.0657 7.58402H13.3116L17.5763 11.8357H17.6661V7.58402H20.2714Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="cfl_filter0_f_0_80"
          x="-2.61753e-08"
          y="5.44314e-08"
          width="31.316"
          height="26.3053"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="BackgroundImageFix"
            result="shape"
          />
          <FeGaussianBlur
            stdDeviation="0.93948"
            result="effect1_foregroundBlur_0_80"
          />
        </Filter>
        <LinearGradient
          id="cfl_paint0_linear_0_80"
          x1="1.87898"
          y1="17.85"
          x2="29.4371"
          y2="17.85"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="cfl_paint1_linear_0_80"
          x1="5.81583"
          y1="4.56319"
          x2="18.3094"
          y2="22.8871"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
        <LinearGradient
          id="cfl_paint2_linear_0_80"
          x1="7.68604"
          y1="5.83808"
          x2="17.8058"
          y2="20.6805"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#CAE8B4" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function CoinFarRight({
  width = 39.6393,
  height = 35.1346,
}: VectorSize) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 39.6393 35.1346"
      fill="none"
    >
      <G filter="url(#cfr_filter0_f_0_73)">
        <Path
          d="M3.60392 15.3152L3.60392 19.8196C3.60392 22.9257 5.31236 25.9045 8.35343 28.1009C11.3945 30.2972 15.5191 31.5311 19.8198 31.5311C24.1206 31.5311 28.2451 30.2972 31.2862 28.1009C34.3273 25.9045 36.0357 22.9257 36.0357 19.8196V15.3152H3.60392Z"
          fill="url(#cfr_paint0_linear_0_73)"
        />
        <G>
          <Ellipse
            cx="19.8194"
            cy="15.315"
            rx="16.2159"
            ry="11.7115"
            fill="url(#cfr_paint1_linear_0_73)"
          />
          <Mask id="cfr_stroke0_0_73" fill="white">
            <Path d="M36.0354 15.315C36.0354 21.7831 28.7752 27.0265 19.8194 27.0265C10.8636 27.0265 3.60354 21.7831 3.60354 15.315C3.60354 8.84695 10.8636 3.60354 19.8194 3.60354C28.7752 3.60354 36.0354 8.84695 36.0354 15.315Z" />
          </Mask>
          <Ellipse
            cx="19.8194"
            cy="15.315"
            rx="16.2159"
            ry="11.7115"
            strokeWidth="1.80177"
            stroke="#EEF9E4"
            mask="url(#cfr_stroke0_0_73)"
          />
        </G>
        <Ellipse
          cx="19.8196"
          cy="15.3151"
          rx="13.1349"
          ry="9.48631"
          fill="url(#cfr_paint2_linear_0_73)"
        />
        <Mask id="cfr_stroke1_0_73" fill="white">
          <Path d="M32.9545 15.3151C32.9545 20.5543 27.0738 24.8014 19.8196 24.8014C12.5654 24.8014 6.68468 20.5543 6.68468 15.3151C6.68468 10.076 12.5654 5.82881 19.8196 5.82881C27.0738 5.82881 32.9545 10.076 32.9545 15.3151Z" />
        </Mask>
        <Ellipse
          opacity="0.5"
          cx="19.8196"
          cy="15.3151"
          rx="13.1349"
          ry="9.48631"
          strokeWidth="1.80177"
          stroke="#2D6A2D"
          mask="url(#cfr_stroke1_0_73)"
        />
        <Path
          d="M26.163 14.0753V14.9737H13.4759V14.0753H26.163ZM26.163 16.0157V16.914H13.4759V16.0157H26.163ZM25.2488 10.7156V19.9144H22.6429L17.5743 14.6053H17.4872V19.9144H14.415V10.7156H17.0581L22.077 16.0157H22.1827V10.7156H25.2488Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="cfr_filter0_f_0_73"
          x="0"
          y="0"
          width="39.6393"
          height="35.1346"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="BackgroundImageFix"
            result="shape"
          />
          <FeGaussianBlur
            stdDeviation="1.80177"
            result="effect1_foregroundBlur_0_73"
          />
        </Filter>
        <LinearGradient
          id="cfr_paint0_linear_0_73"
          x1="3.60392"
          y1="23.4231"
          x2="36.0357"
          y2="23.4231"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="cfr_paint1_linear_0_73"
          x1="8.23665"
          y1="6.94968"
          x2="24.1189"
          y2="28.9405"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
        <LinearGradient
          id="cfr_paint2_linear_0_73"
          x1="10.4375"
          y1="8.53918"
          x2="23.3022"
          y2="26.3518"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#CAE8B4" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

/** The glow's colour is the theme's (`onboarding.ready.glow`). */
export function ReadyGlow({
  width = 660,
  height = 660,
  color,
}: VectorSize & { color: string }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 660 660" fill="none">
      <G filter="url(#glow_filter0_f_0_79)">
        <Circle cx="330" cy="330" r="170" fill={color} />
      </G>
      <Defs>
        <Filter
          id="glow_filter0_f_0_79"
          x="0"
          y="0"
          width="660"
          height="660"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="BackgroundImageFix"
            result="shape"
          />
          <FeGaussianBlur
            stdDeviation="80"
            result="effect1_foregroundBlur_0_79"
          />
        </Filter>
      </Defs>
    </Svg>
  );
}
