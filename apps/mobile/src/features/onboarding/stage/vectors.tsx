// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Vector art for the onboarding, as react-native-svg components: the logo
 * (assets/images/logo.svg, the mark from the brand's logo-full.svg), the
 * Welcome coins (Figma node 50:214), and the intro's trend line and arrow
 * (I3-4, 57:808). Converted from Figma's SVG export with every
 * gradient, mask and shadow filter kept, so they draw exactly as in Figma at
 * any size. Each draws once; the stage moves them with view transforms, so
 * animating them never redraws the vector.
 *
 * Shapes are Figma's: edit them in Figma and export again rather than by hand.
 */
import Svg, {
  Defs,
  Ellipse,
  Rect,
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
  Polygon,
  Stop,
} from "react-native-svg";

export type VectorSize = { width?: number; height?: number };

/** The logo's width over its height. */
export const LOGO_ASPECT = 371.13 / 363.26;

export function Logo({ width = 371.13, height = 363.26 }: VectorSize) {
  return (
    <Svg width={width} height={height} viewBox="0 0 371.13 363.26" fill="none">
      <G>
        <Polygon
          fill="#2E7D32"
          points="371.13 297.95 216.34 363.26 216.34 0 348.76 70.68 371.13 297.95"
        />
        <Polygon
          fill="#2E7D32"
          points="177.88 183.38 177.84 215.67 0 303.09 44.71 42.2 113.16 134.04 177.88 183.38"
        />
        <Polygon
          fill="#2E7D32"
          points="210.19 1.59 210.17 200.59 119.99 131.11 210.19 1.59"
        />
        <Polygon
          fill="#2E7D32"
          points="150.85 75.29 116.15 125.28 49.93 38.63 150.85 75.29"
        />
      </G>
      <G>
        <Path
          fill="#A3F067"
          d="m354.29,287.93l-122.18,51.56V8.42l15.77,8.42v275.1c10.4-4.39,21.9,3.25,21.9,14.53l53.19-22.45c-.77-9.34,4.55-18.12,13.18-21.77l-17.14-207.45,14.87,7.94,20.41,225.18Z"
        />
        <Path
          fill="#A3F067"
          d="m162.12,171.37l-.05,34.47L20.76,275.31,57.72,59.65l13.01,17.46h0s-25.29,147.59-25.29,147.59c8.67-4.26,18.51,3.1,16.88,12.61l69.95-34.39c0-7.97,4.53-15.24,11.68-18.75v-26.65l18.18,13.86Z"
        />
        <Polygon
          fill="#A3F067"
          points="210.19 1.59 210.19 29.2 131.61 140.06 119.99 131.1 210.19 1.59"
        />
        <Polygon
          fill="#A3F067"
          points="125.43 111.91 116.14 125.28 49.94 38.63 77.69 48.71 125.43 111.91"
        />
      </G>
    </Svg>
  );
}

export function CoinFar1({ width = 34, height = 28.56 }: VectorSize) {
  return (
    <Svg width={width} height={height} viewBox="0 0 34 28.56" fill="none">
      <G>
        <Path
          d="M0 12.24V16.32C0 19.5663 1.79107 22.6795 4.97918 24.975C8.1673 27.2704 12.4913 28.56 17 28.56C21.5087 28.56 25.8327 27.2704 29.0208 24.975C32.2089 22.6795 34 19.5663 34 16.32V12.24H0Z"
          fill="url(#paint0_linear_0_4_coinfar1)"
        />
        <Ellipse
          cx="17"
          cy="12.24"
          rx="17"
          ry="12.24"
          fill="url(#paint1_linear_0_4_coinfar1)"
        />
        <Mask id="stroke0_0_4_coinfar1" fill="white">
          <Path d="M29.9201 12.24C29.9201 17.3776 24.1356 21.5424 17.0001 21.5424C9.86456 21.5424 4.08008 17.3776 4.08008 12.24C4.08008 7.10243 9.86456 2.93761 17.0001 2.93761C24.1356 2.93761 29.9201 7.10243 29.9201 12.24Z" />
        </Mask>
        <Ellipse
          opacity="0.55"
          cx="17.0001"
          cy="12.24"
          rx="12.92"
          ry="9.3024"
          strokeWidth="2"
          stroke="#2D6A2D"
          mask="url(#stroke0_0_4_coinfar1)"
        />
        <Path
          d="M22.8497 11.1003V11.9262H11.1501V11.1003H22.8497ZM22.8497 12.8842V13.71H11.1501V12.8842H22.8497ZM22.0067 8.01164V16.4684H19.6037L14.9296 11.5876H14.8493V16.4684H12.0161V8.01164H14.4536L19.0818 12.8842H19.1793V8.01164H22.0067Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <LinearGradient
          id="paint0_linear_0_4_coinfar1"
          x1="0"
          y1="20.4"
          x2="34"
          y2="20.4"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="paint1_linear_0_4_coinfar1"
          x1="4.85714"
          y1="3.49714"
          x2="21.44"
          y2="26.5289"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function CoinFar2({ width = 38, height = 30.6 }: VectorSize) {
  return (
    <Svg width={width} height={height} viewBox="0 0 38 30.6" fill="none">
      <G filter="url(#filter0_f_0_4_coinfar2)">
        <Path
          d="M4 13.3V17.3C4 19.7665 5.58035 22.132 8.3934 23.8761C11.2064 25.6202 15.0218 26.6 19 26.6C22.9782 26.6 26.7936 25.6202 29.6066 23.8761C32.4196 22.132 34 19.7665 34 17.3V13.3H4Z"
          fill="url(#paint0_linear_0_4_coinfar2)"
        />
        <Ellipse
          cx="19"
          cy="13.3"
          rx="15"
          ry="9.3"
          fill="url(#paint1_linear_0_4_coinfar2)"
        />
        <Mask id="stroke0_0_4_coinfar2" fill="white">
          <Path d="M30.4001 13.3C30.4001 17.2035 25.2961 20.368 19.0001 20.368C12.7041 20.368 7.6001 17.2035 7.6001 13.3C7.6001 9.39645 12.7041 6.23199 19.0001 6.23199C25.2961 6.23199 30.4001 9.39645 30.4001 13.3Z" />
        </Mask>
        <Ellipse
          opacity="0.55"
          cx="19.0001"
          cy="13.3"
          rx="11.4"
          ry="7.068"
          strokeWidth="2"
          stroke="#2D6A2D"
          mask="url(#stroke0_0_4_coinfar2)"
        />
        <Path
          d="M24.1615 12.434V13.0615H13.8384V12.434H24.1615ZM24.1615 13.7894V14.4169H13.8384V13.7894H24.1615ZM23.4177 10.0872V16.5127H21.2974L17.1732 12.8043H17.1023V16.5127H14.6025V10.0872H16.7532L20.8369 13.7894H20.9229V10.0872H23.4177Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="filter0_f_0_4_coinfar2"
          x="0"
          y="0"
          width="38"
          height="30.6"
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
            stdDeviation="2"
            result="effect1_foregroundBlur_0_4"
          />
        </Filter>
        <LinearGradient
          id="paint0_linear_0_4_coinfar2"
          x1="4"
          y1="19.95"
          x2="34"
          y2="19.95"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="paint1_linear_0_4_coinfar2"
          x1="8.28571"
          y1="6.65714"
          x2="20.1857"
          y2="25.8506"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function CoinTopLeft({ width = 96.1537, height = 84.4016 }: VectorSize) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 96.1537 84.4016"
      fill="none"
    >
      <G filter="url(#filter0_d_0_4_cointopleft)">
        <Path
          d="M21.3675 26.5313V32.9415C21.3675 37.6168 24.1815 42.1006 29.1905 45.4065C34.1994 48.7125 40.9931 50.5697 48.0768 50.5697C55.1606 50.5697 61.9542 48.7125 66.9632 45.4065C71.9722 42.1006 74.7862 37.6168 74.7862 32.9415V26.5313H21.3675Z"
          fill="url(#paint0_linear_0_4_cointopleft)"
        />
        <Ellipse
          cx="48.0769"
          cy="26.5313"
          rx="26.7093"
          ry="17.6282"
          fill="url(#paint1_linear_0_4_cointopleft)"
        />
        <Mask id="stroke0_0_4_cointopleft" fill="white">
          <Path d="M68.3756 26.5314C68.3756 33.9306 59.2874 39.9288 48.0765 39.9288C36.8657 39.9288 27.7774 33.9306 27.7774 26.5314C27.7774 19.1322 36.8657 13.134 48.0765 13.134C59.2874 13.134 68.3756 19.1322 68.3756 26.5314Z" />
        </Mask>
        <Ellipse
          opacity="0.55"
          cx="48.0765"
          cy="26.5314"
          rx="20.2991"
          ry="13.3974"
          strokeWidth="2.67093"
          stroke="#2D6A2D"
          mask="url(#stroke0_0_4_cointopleft)"
        />
        <Path
          d="M57.2673 24.8901V26.0795H38.8856V24.8901H57.2673ZM57.2673 27.4592V28.6486H38.8856V27.4592H57.2673ZM55.9427 20.4417V32.6212H52.1673L44.8236 25.5918H44.6975V32.6212H40.2462V20.4417H44.0757L51.3473 27.4592H51.5005V20.4417H55.9427Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="filter0_d_0_4_cointopleft"
          x="-8.48959e-08"
          y="0"
          width="96.1537"
          height="84.4016"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <FeOffset dy="12.4644" />
          <FeGaussianBlur stdDeviation="10.6837" />
          <FeColorMatrix
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.35 0"
          />
          <FeBlend
            mode="normal"
            in2="BackgroundImageFix"
            result="effect1_dropShadow_0_4"
          />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="effect1_dropShadow_0_4"
            result="shape"
          />
        </Filter>
        <LinearGradient
          id="paint0_linear_0_4_cointopleft"
          x1="21.3675"
          y1="38.5505"
          x2="74.7862"
          y2="38.5505"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="paint1_linear_0_4_cointopleft"
          x1="28.9988"
          y1="13.9397"
          x2="52.154"
          y2="49.0235"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function CoinRight({ width = 93.4437, height = 73.7237 }: VectorSize) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 93.4437 73.7237"
      fill="none"
    >
      <G filter="url(#filter0_d_0_4_coinright)">
        <Path
          d="M19.3332 22.2975V28.8708C19.3332 32.6481 22.2187 36.2706 27.3551 38.9415C32.4915 41.6124 39.4579 43.1129 46.7218 43.1129C53.9857 43.1129 60.9521 41.6124 66.0885 38.9415C71.2249 36.2706 74.1104 32.6481 74.1104 28.8708V22.2975L19.3332 22.2975Z"
          fill="url(#paint0_linear_0_4_coinright)"
        />
        <Ellipse
          cx="46.7219"
          cy="22.2976"
          rx="27.3886"
          ry="14.2421"
          fill="url(#paint1_linear_0_4_coinright)"
        />
        <Mask id="stroke0_0_4_coinright" fill="white">
          <Path d="M67.537 22.2975C67.537 28.2754 58.2177 33.1215 46.7217 33.1215C35.2257 33.1215 25.9063 28.2754 25.9063 22.2975C25.9063 16.3196 35.2257 11.4735 46.7217 11.4735C58.2177 11.4735 67.537 16.3196 67.537 22.2975Z" />
        </Mask>
        <Ellipse
          opacity="0.55"
          cx="46.7217"
          cy="22.2975"
          rx="20.8154"
          ry="10.824"
          strokeWidth="2.73886"
          stroke="#2D6A2D"
          mask="url(#stroke0_0_4_coinright)"
        />
        <Path
          d="M56.1462 20.9714V21.9323H37.297V20.9714H56.1462ZM56.1462 23.047V24.008H37.297V23.047H56.1462ZM54.7879 17.3775V27.2175H50.9165L43.386 21.5384H43.2567V27.2175H38.6922V17.3775H42.6191L50.0756 23.047H50.2327V17.3775H54.7879Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="filter0_d_0_4_coinright"
          x="-6.36355e-07"
          y="0"
          width="93.4437"
          height="73.7237"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <FeOffset dy="11.2777" />
          <FeGaussianBlur stdDeviation="9.66658" />
          <FeColorMatrix
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.35 0"
          />
          <FeBlend
            mode="normal"
            in2="BackgroundImageFix"
            result="effect1_dropShadow_0_4"
          />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="effect1_dropShadow_0_4"
            result="shape"
          />
        </Filter>
        <LinearGradient
          id="paint0_linear_0_4_coinright"
          x1="19.3332"
          y1="32.7052"
          x2="74.1104"
          y2="32.7052"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="paint1_linear_0_4_coinright"
          x1="27.1586"
          y1="12.1247"
          x2="43.8145"
          y2="44.1553"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function CoinFrontLeft({
  width = 113.159,
  height = 89.9316,
}: VectorSize) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 113.159 89.9316"
      fill="none"
    >
      <G filter="url(#filter0_d_0_4_coinfrontleft)">
        <Path
          d="M17.8673 29.8978V39.1887C17.8673 45.1437 21.9459 50.8547 29.2059 55.0655C36.4658 59.2763 46.3125 61.6419 56.5796 61.6419C66.8467 61.6419 76.6934 59.2763 83.9533 55.0655C91.2133 50.8547 95.2919 45.1437 95.2919 39.1887V29.8978H17.8673Z"
          fill="url(#paint0_linear_0_4_coinfrontleft)"
        />
        <Ellipse
          cx="56.5795"
          cy="29.8978"
          rx="38.7123"
          ry="22.4531"
          fill="url(#paint1_linear_0_4_coinfrontleft)"
        />
        <Mask id="stroke0_0_4_coinfrontleft" fill="white">
          <Path d="M86.0008 29.8978C86.0008 39.3222 72.8284 46.9622 56.5795 46.9622C40.3305 46.9622 27.1581 39.3222 27.1581 29.8978C27.1581 20.4734 40.3305 12.8334 56.5795 12.8334C72.8284 12.8334 86.0008 20.4734 86.0008 29.8978Z" />
        </Mask>
        <Ellipse
          opacity="0.55"
          cx="56.5795"
          cy="29.8978"
          rx="29.4213"
          ry="17.0644"
          strokeWidth="3.87123"
          stroke="#2D6A2D"
          mask="url(#stroke0_0_4_coinfrontleft)"
        />
        <Path
          d="M69.9006 27.8072V29.3221H43.2584V27.8072H69.9006ZM69.9006 31.0794V32.5944H43.2584V31.0794H69.9006ZM67.9808 22.1412V37.6543H62.5087L51.8649 28.701H51.682V37.6543H45.2304V22.1412H50.7809L61.3202 31.0794H61.5423V22.1412H67.9808Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="filter0_d_0_4_coinfrontleft"
          x="8.9177e-07"
          y="-1.40459e-07"
          width="113.159"
          height="89.9316"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <FeOffset dy="10.4225" />
          <FeGaussianBlur stdDeviation="8.93361" />
          <FeColorMatrix
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.35 0"
          />
          <FeBlend
            mode="normal"
            in2="BackgroundImageFix"
            result="effect1_dropShadow_0_4"
          />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="effect1_dropShadow_0_4"
            result="shape"
          />
        </Filter>
        <LinearGradient
          id="paint0_linear_0_4_coinfrontleft"
          x1="17.8673"
          y1="45.7698"
          x2="95.2919"
          y2="45.7698"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="paint1_linear_0_4_coinfrontleft"
          x1="28.9279"
          y1="13.8599"
          x2="56.7699"
          y2="61.8633"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function CoinFrontRight({
  width = 103.11,
  height = 76.0437,
}: VectorSize) {
  return (
    <Svg width={width} height={height} viewBox="0 0 103.11 76.0437" fill="none">
      <G filter="url(#filter0_d_0_4_coinfrontright)">
        <Path
          d="M19.3332 22.8775V30.6108C19.3332 34.5419 22.728 38.3119 28.7707 41.0916C34.8135 43.8713 43.0093 45.4329 51.5551 45.4329C60.1009 45.4329 68.2966 43.8713 74.3394 41.0916C80.3822 38.3119 83.777 34.5419 83.777 30.6108V22.8775H19.3332Z"
          fill="url(#paint0_linear_0_4_coinfrontright)"
        />
        <Ellipse
          cx="51.5551"
          cy="22.8776"
          rx="32.2219"
          ry="14.8221"
          fill="url(#paint1_linear_0_4_coinfrontright)"
        />
        <Mask id="stroke0_0_4_coinfrontright" fill="white">
          <Path d="M76.0438 22.8775C76.0438 29.0989 65.0798 34.1423 51.5551 34.1423C38.0304 34.1423 27.0665 29.0989 27.0665 22.8775C27.0665 16.6561 38.0304 11.6127 51.5551 11.6127C65.0798 11.6127 76.0438 16.6561 76.0438 22.8775Z" />
        </Mask>
        <Ellipse
          opacity="0.55"
          cx="51.5551"
          cy="22.8775"
          rx="24.4887"
          ry="11.2648"
          strokeWidth="3.22219"
          stroke="#2D6A2D"
          mask="url(#stroke0_0_4_coinfrontright)"
        />
        <Path
          d="M62.6427 21.4974V22.4975H40.4673V21.4974H62.6427ZM62.6427 23.6576V24.6576H40.4673V23.6576H62.6427ZM61.0448 17.7572V27.9979H56.4901L47.6308 22.0875H47.4786V27.9979H42.1087V17.7572H46.7286L55.5009 23.6576H55.6857V17.7572H61.0448Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="filter0_d_0_4_coinfrontright"
          x="-9.33363e-07"
          y="0"
          width="103.11"
          height="76.0437"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <FeOffset dy="11.2777" />
          <FeGaussianBlur stdDeviation="9.66658" />
          <FeColorMatrix
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.35 0"
          />
          <FeBlend
            mode="normal"
            in2="BackgroundImageFix"
            result="effect1_dropShadow_0_4"
          />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="effect1_dropShadow_0_4"
            result="shape"
          />
        </Filter>
        <LinearGradient
          id="paint0_linear_0_4_coinfrontright"
          x1="19.3332"
          y1="34.1552"
          x2="83.777"
          y2="34.1552"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="paint1_linear_0_4_coinfrontright"
          x1="28.5395"
          y1="12.2904"
          x2="44.6178"
          y2="47.2432"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function CoinForeground({
  width = 51.5551,
  height = 44.0152,
}: VectorSize) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 51.5551 44.0152"
      fill="none"
    >
      <G filter="url(#filter0_f_0_4_coinforeground)">
        <Path
          d="M4.83333 19.4943V24.5209C4.83333 28.4093 7.03996 32.1384 10.9678 34.8878C14.8956 37.6373 20.2228 39.1819 25.7776 39.1819C31.3323 39.1819 36.6596 37.6373 40.5874 34.8878C44.5152 32.1384 46.7218 28.4093 46.7218 24.5209V19.4943H4.83333Z"
          fill="url(#paint0_linear_0_4_coinforeground)"
        />
        <Ellipse
          cx="25.7775"
          cy="19.4943"
          rx="20.9443"
          ry="14.661"
          fill="url(#paint1_linear_0_4_coinforeground)"
        />
        <Mask id="stroke0_0_4_coinforeground" fill="white">
          <Path d="M41.6952 19.4943C41.6952 25.6481 34.5686 30.6367 25.7775 30.6367C16.9865 30.6367 9.85992 25.6481 9.85992 19.4943C9.85992 13.3406 16.9865 8.35197 25.7775 8.35197C34.5686 8.35197 41.6952 13.3406 41.6952 19.4943Z" />
        </Mask>
        <Ellipse
          opacity="0.55"
          cx="25.7775"
          cy="19.4943"
          rx="15.9176"
          ry="11.1423"
          strokeWidth="2.09443"
          stroke="#2D6A2D"
          mask="url(#stroke0_0_4_coinforeground)"
        />
        <Path
          d="M32.9846 18.1293V19.1185H18.5706V18.1293H32.9846ZM32.9846 20.2659V21.2551H18.5706V20.2659H32.9846ZM31.9459 14.4297V24.5591H28.9854L23.2269 18.7129H23.1279V24.5591H19.6375V14.4297H22.6404L28.3424 20.2659H28.4626V14.4297H31.9459Z"
          fill="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="filter0_f_0_4_coinforeground"
          x="0"
          y="0"
          width="51.5551"
          height="44.0152"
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
            stdDeviation="2.41664"
            result="effect1_foregroundBlur_0_4"
          />
        </Filter>
        <LinearGradient
          id="paint0_linear_0_4_coinforeground"
          x1="4.83333"
          y1="29.3381"
          x2="46.7218"
          y2="29.3381"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#4CAF50" />
          <Stop offset="0.5" stopColor="#2D6A2D" />
          <Stop offset="1" stopColor="#1A3A1A" />
        </LinearGradient>
        <LinearGradient
          id="paint1_linear_0_4_coinforeground"
          x1="10.8174"
          y1="9.02214"
          x2="30.4965"
          y2="37.1352"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#CAE8B4" />
          <Stop offset="0.5" stopColor="#A8E063" />
          <Stop offset="1" stopColor="#4CAF50" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function TrendLine({ width = 286.001, height = 178.001 }: VectorSize) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 286.001 178.001"
      fill="none"
    >
      <G filter="url(#filter0_d_0_28_trendline)">
        <Path
          d="M15.0001 155.001C61.0001 153.001 81.0001 117.001 121 109.001C163 101.001 183 43.0008 271 7.00079"
          strokeWidth="6"
          strokeLinecap="round"
          stroke="url(#paint0_linear_0_28_trendline)"
        />
      </G>
      <Defs>
        <Filter
          id="filter0_d_0_28_trendline"
          x="2.38419e-07"
          y="0"
          width="286.001"
          height="178.001"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <FeOffset dy="8" />
          <FeGaussianBlur stdDeviation="6" />
          <FeColorMatrix
            type="matrix"
            values="0 0 0 0 0.05 0 0 0 0 0.15 0 0 0 0 0.05 0 0 0 0.2 0"
          />
          <FeBlend
            mode="normal"
            in2="BackgroundImageFix"
            result="effect1_dropShadow_0_28"
          />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="effect1_dropShadow_0_28"
            result="shape"
          />
        </Filter>
        <LinearGradient
          id="paint0_linear_0_28_trendline"
          x1="15.0001"
          y1="81.0008"
          x2="271"
          y2="81.0008"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor="#A8E063" />
          <Stop offset="1" stopColor="#2D6A2D" />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

export function TrendArrow({ width = 64, height = 55 }: VectorSize) {
  return (
    <Svg width={width} height={height} viewBox="0 0 64 55" fill="none">
      <G filter="url(#filter0_d_0_26_trendarrow)">
        <Path
          d="M49.5 6.50001L27.5 32.5L14.5 7.50001L49.5 6.50001Z"
          fill="#2D6A2D"
          strokeWidth="5"
          strokeLinejoin="round"
          stroke="#2D6A2D"
        />
      </G>
      <Defs>
        <Filter
          id="filter0_d_0_26_trendarrow"
          x="0"
          y="0"
          width="64"
          height="55"
          filterUnits="userSpaceOnUse"
        >
          <FeFlood floodOpacity="0" result="BackgroundImageFix" />
          <FeColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            result="hardAlpha"
          />
          <FeOffset dy="8" />
          <FeGaussianBlur stdDeviation="6" />
          <FeColorMatrix
            type="matrix"
            values="0 0 0 0 0.05 0 0 0 0 0.15 0 0 0 0 0.05 0 0 0 0.2 0"
          />
          <FeBlend
            mode="normal"
            in2="BackgroundImageFix"
            result="effect1_dropShadow_0_26"
          />
          <FeBlend
            mode="normal"
            in="SourceGraphic"
            in2="effect1_dropShadow_0_26"
            result="shape"
          />
        </Filter>
      </Defs>
    </Svg>
  );
}

// ── Coin stacks (I3-4) ───────────────────────────────────────────────────────
// Figma draws each stack as one vector; these are its parts, so the coins can
// land one at a time. Every coin has the same shape: a 62 × 22 face ellipse
// with a 2.5 pt white rim inside it, on an edge 11 pt deep. Coins sit 14 pt
// apart. The stack's drop shadow (0 10, blur 9, 16%) is its own layer.

/** A coin's box: the face's top to the edge's bottom. */
export const STACK_COIN = { width: 62, height: 33, pitch: 14 } as const;

export type StackCoinColors = {
  /** The edge, left to right. */
  edge: readonly [string, string];
  /** The face, top left to bottom right. */
  face: readonly [string, string];
};

export function StackCoin({
  colors,
  naira = false,
}: {
  colors: StackCoinColors;
  /** The ₦ on the top coin of the tallest stack. */
  naira?: boolean;
}) {
  return (
    <Svg width={62} height={33} viewBox="0 0 62 33" fill="none">
      <Path
        d="M0 11V22C0 24.9174 3.2661 27.7153 9.0797 29.7782C14.8933 31.8411 22.7783 33 31 33C39.2217 33 47.1067 31.8411 52.9203 29.7782C58.7339 27.7153 62 24.9174 62 22V11H0Z"
        fill="url(#edge)"
      />
      <Ellipse cx="31" cy="11" rx="31" ry="11" fill="url(#face)" />
      <Mask id="rim" fill="white">
        <Ellipse cx="31" cy="11" rx="31" ry="11" />
      </Mask>
      <Ellipse
        cx="31"
        cy="11"
        rx="31"
        ry="11"
        strokeWidth="2.5"
        stroke="white"
        mask="url(#rim)"
      />
      {naira && (
        <Path
          d="M40.4177 9.7259V10.6492H21.5825V9.7259H40.4177ZM40.4177 11.7202V12.6435H21.5825V11.7202H40.4177ZM39.0605 6.2727V15.7273H35.1919L27.667 10.2706H27.5378V15.7273H22.9767V6.2727H26.9007L34.3517 11.7202H34.5087V6.2727H39.0605Z"
          fill="white"
        />
      )}
      <Defs>
        <LinearGradient
          id="edge"
          x1="0"
          y1="22"
          x2="62"
          y2="22"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor={colors.edge[0]} />
          <Stop offset="1" stopColor={colors.edge[1]} />
        </LinearGradient>
        <LinearGradient
          id="face"
          x1="8.8571"
          y1="3.1429"
          x2="18.7621"
          y2="31.0568"
          gradientUnits="userSpaceOnUse"
        >
          <Stop stopColor={colors.face[0]} />
          <Stop offset="1" stopColor={colors.face[1]} />
        </LinearGradient>
      </Defs>
    </Svg>
  );
}

/**
 * The shadow under a stack of `count` coins, drawn alone (the coins move
 * separately). Its box is the stack's Figma export box: 98 wide, the stack's
 * coins inset 18 from the left and 8 from the top.
 */
export function StackShadow({ count }: { count: number }) {
  const top = 19; // the top face's centre
  const bottom = top + (count - 1) * STACK_COIN.pitch; // the bottom face's centre
  const height = bottom + 38;
  return (
    <Svg width={98} height={height} viewBox={`0 0 98 ${height}`} fill="none">
      <G filter="url(#shadow)">
        <Ellipse cx="49" cy={top} rx="31" ry="11" fill="black" />
        <Rect
          x="18"
          y={top}
          width="62"
          height={bottom + 11 - top}
          fill="black"
        />
        <Ellipse cx="49" cy={bottom + 11} rx="31" ry="11" fill="black" />
      </G>
      <Defs>
        <Filter
          id="shadow"
          x="0"
          y="0"
          width="98"
          height={height}
          filterUnits="userSpaceOnUse"
        >
          <FeColorMatrix
            in="SourceAlpha"
            type="matrix"
            values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
          />
          <FeOffset dy="10" />
          <FeGaussianBlur stdDeviation="9" />
          <FeColorMatrix
            type="matrix"
            values="0 0 0 0 0.05 0 0 0 0 0.15 0 0 0 0 0.05 0 0 0 0.16 0"
          />
        </Filter>
      </Defs>
    </Svg>
  );
}
