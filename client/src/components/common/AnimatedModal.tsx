import { type FC, type ReactNode } from 'react';
import { Modal, type ModalProps } from 'antd';
import { motion, AnimatePresence } from 'framer-motion';

interface AnimatedModalProps extends ModalProps {
  children?: ReactNode;
}

const modalVariants = {
  hidden: {
    opacity: 0,
    scale: 0.92,
    y: 20,
  },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      duration: 0.25,
      ease: [0.25, 0.46, 0.45, 0.94],
    },
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: 10,
    transition: {
      duration: 0.15,
      ease: 'easeIn',
    },
  },
};

const overlayVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

/**
 * 带动画的 Modal 包装器
 * - framer-motion 入场/退场动画
 * - 统一的样式约定
 * - 响应式宽度：桌面 640px，移动端自适应
 */
const AnimatedModal: FC<AnimatedModalProps> = ({
  children,
  open,
  width,
  styles,
  ...restProps
}) => {
  return (
    <AnimatePresence mode="wait">
      {open && (
        <Modal
          {...restProps}
          open={open}
          width={width || 640}
          styles={{
            ...styles,
            wrapper: {
              // 响应式宽度
              '--modal-max-width': 'min(640px, 90vw)',
              ...styles?.wrapper,
            },
          }}
          modalRender={(modalDom) => (
            <>
              <motion.div
                key="modal-overlay"
                variants={overlayVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0, 0, 0, 0.45)',
                  zIndex: 999,
                }}
              />
              <motion.div
                key="modal-content"
                variants={modalVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                {modalDom}
              </motion.div>
            </>
          )}
        >
          {children}
        </Modal>
      )}
    </AnimatePresence>
  );
};

export default AnimatedModal;