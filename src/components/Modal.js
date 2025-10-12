import React from "react";

const Modal = ({ isOpen, onClose, title, children, type = "info" }) => {
  if (!isOpen) return null;

  const getTypeStyles = () => {
    switch (type) {
      case "success":
        return "border-green-500 bg-green-900";
      case "warning":
        return "border-yellow-500 bg-yellow-900";
      case "error":
        return "border-red-500 bg-red-900";
      case "investigation":
        return "border-blue-500 bg-blue-900";
      default:
        return "border-gray-500 bg-gray-800";
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50">
      <div
        className={`max-w-md w-full mx-4 p-6 rounded-lg border-2 ${getTypeStyles()}`}
      >
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xl font-bold text-white">{title}</h3>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-2xl font-bold"
          >
            ×
          </button>
        </div>
        <div className="text-white mb-6">{children}</div>
        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

export default Modal;




