import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

interface LiruneHeadingDividerProps {
  color: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const SEGMENTS = 20;

/**
 * Subtle tapered fading accent divider rendered under primary Library headings.
 */
export const LiruneHeadingDivider: React.FC<LiruneHeadingDividerProps> = ({
  color,
  testID,
  style,
}) => (
  <View
    testID={testID}
    accessible={false}
    importantForAccessibility="no-hide-descendants"
    style={[
      {
        width: '100%',
        maxWidth: 320,
        height: 3,
        marginTop: 6,
        flexDirection: 'row',
        alignItems: 'center',
      },
      style,
    ]}
  >
    {Array.from({ length: SEGMENTS }, (_, index) => {
      const progress = index / (SEGMENTS - 1);
      const opacity = Number((0.85 * Math.pow(1 - progress, 1.65)).toFixed(3));
      const height = Number((2.5 - progress * 1.4).toFixed(2));
      return (
        <View
          key={index}
          style={{
            flex: 1,
            height,
            backgroundColor: color,
            opacity,
          }}
        />
      );
    })}
  </View>
);
