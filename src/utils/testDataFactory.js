function buildCardPayload({ name, idList, description = '', idLabels = [] }) {
  return {
    name,
    desc: description,
    idList,
    idLabels: [...idLabels],
  };
}

function buildBoardPayload({ name, description = '', defaultLists = false }) {
  return {
    name,
    desc: description,
    defaultLists,
  };
}

function buildLabelPayload({ name, idBoard, color = 'green' }) {
  return {
    name,
    idBoard,
    color,
  };
}

function buildChecklistPayload({ name, idCard }) {
  return {
    name,
    idCard,
  };
}

module.exports = {
  buildBoardPayload,
  buildCardPayload,
  buildChecklistPayload,
  buildLabelPayload,
};
