/**
 * @license
 * Copyright SOAJS All Rights Reserved.
 *
 * Use of this source code is governed by an Apache license that can be
 * found in the LICENSE file at the root of this repository
 */

"use strict";

const helper = require("../../../helper.js");
const driver = helper.requireModule('./bl/integration/openam.js');
const integrationLib = helper.requireModule('./bl/integration/lib.js');
const assert = require('assert');
const nock = require("nock");

describe("Unit test for: openam - integration", () => {
	let soajs = {
		"servicesConfig": {
			"oauth": {}
		},
		"log": {
			"error": (msg) => {
				console.log(msg);
			},
			"debug": (msg) => {
				console.log(msg);
			}
		}
	};
	before((done) => {
		integrationLib.loadDrivers();
		done();
	});
	
	it("test - openamLogin - error config", (done) => {
		driver.login(soajs, {}, (error) => {
			assert.equal(error.code, "420");
			done();
		});
	});
	it("test - openamLogin - error OpenAM connection", (done) => {
		soajs.servicesConfig.oauth = {
			"openam": {
				"attributesURL": "https://test.com/openam/identity/json/attributes",
				"attributesMap": [
					{"field": 'sAMAccountName', "mapTo": 'id'},
					{"field": 'sAMAccountName', "mapTo": 'username'},
					{"field": 'mail', "mapTo": 'email'},
					{"field": 'givenname', "mapTo": 'firstName'},
					{"field": 'sn', "mapTo": 'lastName'}
				],
				"timeout": 5000
			}
		};
		let input = {
			"token": "123456"
		};
		nock('https://test.com')
			.post('/openam/identity/json/attributes')
			.query(true) // any params sent
			.replyWithError('something awful happened');
		
		driver.login(soajs, input, (error) => {
			assert.equal(error.code, "710");
			done();
		});
	});
	it("test - openamLogin - OpenAM answers an error status", (done) => {
		soajs.servicesConfig.oauth = {
			"openam": {
				"attributesURL": "https://test.com/openam/identity/json/attributes",
				"attributesMap": [],
				"timeout": 5000
			}
		};
		nock('https://test.com')
			.post('/openam/identity/json/attributes')
			.reply(401, {"code": 401, "reason": "Unauthorized"});
		
		driver.login(soajs, {"token": "123456"}, (error) => {
			assert.equal(error.code, "711");
			done();
		});
	});
	it("test - openamLogin - OpenAM does not answer in time", (done) => {
		// a local server that takes the request and never answers
		let sockets = [];
		let server = require("http").createServer(() => {
		});
		server.on("connection", (socket) => sockets.push(socket));
		server.listen(0, "127.0.0.1", () => {
			soajs.servicesConfig.oauth = {
				"openam": {
					"attributesURL": "http://127.0.0.1:" + server.address().port + "/openam/identity/json/attributes",
					"attributesMap": [],
					"timeout": 50
				}
			};
			driver.login(soajs, {"token": "123456"}, (error) => {
				assert.equal(error.code, "710");
				sockets.forEach((socket) => socket.destroy());
				server.close(() => done());
			});
		});
	});
	it("test - openamLogin - the token is posted as a form", (done) => {
		soajs.servicesConfig.oauth = {
			"openam": {
				"attributesURL": "https://test.com/openam/identity/json/attributes",
				"attributesMap": [{"field": 'sn', "mapTo": 'lastName'}],
				"timeout": 5000
			}
		};
		let sent = null;
		nock('https://test.com')
			.post('/openam/identity/json/attributes')
			.reply(function (uri, body) {
				sent = {"body": body, "type": this.req.headers['content-type']};
				return [200, {"attributes": [{"name": 'sn', "values": ['hage']}]}];
			});
		
		driver.login(soajs, {"token": "AQIC5w*AAJ.TSQ="}, (error, record) => {
			assert.ifError(error);
			assert.equal(record.lastName, 'hage');
			assert.deepStrictEqual(sent, {"body": "subjectid=AQIC5w%2AAAJ.TSQ%3D", "type": "application/x-www-form-urlencoded"});
			done();
		});
	});
	it("test - openamLogin - Error in body.parse", (done) => {
		soajs.servicesConfig.oauth = {
			"openam": {
				"attributesURL": "https://test.com/openam/identity/json/attributes",
				"attributesMap": [
					{"field": 'sAMAccountName', "mapTo": 'id'},
					{"field": 'sAMAccountName', "mapTo": 'username'},
					{"field": 'mail', "mapTo": 'email'},
					{"field": 'givenname', "mapTo": 'firstName'},
					{"field": 'sn', "mapTo": 'lastName'}
				],
				"timeout": 5000
			}
		};
		let input = {
			"token": "123456"
		};
		let mockedReply = ''; // sending a string instead of an object
		nock('https://test.com')
			.post('/openam/identity/json/attributes')
			.query(true) // any params sent
			.reply(200, mockedReply);
		
		driver.login(soajs, input, (error) => {
			assert.equal(error.code, "713");
			done();
		});
	});
	it("test - openamLogin", (done) => {
		soajs.servicesConfig.oauth = {
			"openam": {
				"attributesURL": "https://test.com/openam/identity/json/attributes",
				"attributesMap": [
					{"field": 'sAMAccountName', "mapTo": 'id'},
					{"field": 'sAMAccountName', "mapTo": 'username'},
					{"field": 'mail', "mapTo": 'email'},
					{"field": 'givenname', "mapTo": 'firstName'},
					{"field": 'sn', "mapTo": 'lastName'}
				],
				"timeout": 5000
			}
		};
		let input = {
			"token": "123456"
		};
		let mockedReply = {
			attributes: [
				{name: 'sAMAccountName', values: ['etienz']},
				{name: 'mail', values: ['mail@mail.com']},
				{name: 'givenname', values: ['antoine']},
				{name: 'sn', values: ['hage']}
			]
		};
		nock('https://test.com')
			.post('/openam/identity/json/attributes')
			.query(true) // any params sent
			.reply(200, mockedReply);
		
		driver.login(soajs, input, (error, record) => {
			assert.equal(record.lastName, 'hage');
			done();
		});
	});
});