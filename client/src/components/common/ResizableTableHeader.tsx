import React from 'react';
import { Resizable, ResizeCallbackData } from 'react-resizable';

/**
 * 可拖拽调整列宽的表头单元格包装组件
 * 基于 react-resizable 实现
 */
export interface ResizableTitleProps {
  onResize: (e: React.SyntheticEvent, data: ResizeCallbackData) => void;
  width: number;
  minWidth?: number;
  children: React.ReactNode;
}

export const ResizableTitle: React.FC<ResizableTitleProps> = ({ onResize, width, minWidth = 60, children, ...restProps }) => {
  return (
    <Resizable
      width={width}
      height={0}
      minConstraints={[minWidth, 0]}
      maxConstraints={[600, 0]}
      handle={
        <span
          className="resize-handle"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 8,
            height: '100%',
            cursor: 'col-resize',
            zIndex: 1,
            background: 'transparent',
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
          }}
        />
      }
      onResize={onResize}
      draggableOpts={{ enableUserSelectHack: false }}
    >
      <th
        {...restProps}
        style={{
          ...restProps.style,
          position: 'relative',
        }}
      >
        {children}
      </th>
    </Resizable>
  );
};
