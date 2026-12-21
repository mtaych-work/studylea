function isEmptyNode(node) {
    return node === undefined;
}

// create a new node
function node(value, next) {
    const node = [value, next];
    node.isLinkedList = true;
    return node;
}

// Set value of node
function setValue(node, value) {
    node[0] = value;
}

// Set next of node
function setNext(node, nextNode) {
    node[1] = nextNode;
}

// get Value of node
function getValue(node) {
    return node[0];
}

// get Next node of node
function getNext(node) {
    return node[1];
}

// convert linkedlist (list of node) into array
function toArray(node) {
    const arr = [];
    while (node !== undefined) {
        arr.push(this.getValue(node));
        node = this.getNext(node);
    }
    return arr;
}

// convert array into linkedlist
function fromArray(array) {
    if (array.length === 0) {
        return undefined;
    }
    const head = this.node(array[0]);
    let currentNode = head;
    for (let i = 1; i < array.length; i++) {
        const nextNode = this.node(array[i]);
        this.setNext(currentNode, nextNode);
        currentNode = nextNode;
    }
    return head;
}

function isNode(obj) {
    return obj && obj.isLinkedList === true;
}

// print node to console
function print(node) {
    console.log(this.toArray(node).join('->'));
}

